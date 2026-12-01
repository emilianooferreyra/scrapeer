import type { z } from "zod";
import type { ScrapeError } from "../../core/errors";
import { contentHash, sha256 } from "../../core/hash";
import { cleanText } from "../../core/normalize";
import type { Ctx, Provider } from "../../core/provider";
import { redactUrl } from "../../core/redact";
import { err, ok, type Result } from "../../core/result";
import { ProviderId, Resource, SCHEMA_VERSION, type License, type Track } from "../../core/schema";
import { ApiVideoList, type ApiVideo } from "./api";
import { parseIsoDuration, YOUTUBE_API } from "./search";
import { matchYouTubeUrl, parseYouTubeUrl } from "./url";

const ID = "youtube";
const PROVIDER_VERSION = "0.1.0";
const KEY_ENV = "SCRAPEER_YOUTUBE_API_KEY";
/** Fields that change without the video changing; left out of contentHash (docs/03-schema.md). */
const TRACK_VOLATILE = ["provenance", "plays", "popularity", "availability", "artworkUrl"];
/** Largest thumbnail first. */
const THUMBNAILS = ["maxres", "standard", "high", "medium", "default"] as const;
/** YouTube's own suffix for channels it generates per artist ("Rick Astley - Topic"). */
const TOPIC_SUFFIX = " - Topic";

type TrackInput = z.input<typeof Track>;
type ResourceInput = z.input<typeof Resource>;

function failure(kind: ScrapeError["kind"], message: string, url: URL): ScrapeError {
  return { kind, message, provider: ID, url: redactUrl(url) };
}

/**
 * docs/05-providers.md: "creativeCommon" is CC, "youtube" is all rights reserved. YouTube's CC
 * option is Attribution (BY); its version is left null until the terms gate confirms it.
 */
function license(raw: string | undefined): License | null {
  if (raw === "creativeCommon") {
    return { family: "cc", code: "by", version: null, jurisdiction: null, url: null, raw };
  }
  if (raw === "youtube") {
    return {
      family: "all-rights-reserved",
      code: null,
      version: null,
      jurisdiction: null,
      url: null,
      raw,
    };
  }
  return raw === undefined || raw === ""
    ? null
    : { family: "other", code: null, version: null, jurisdiction: null, url: null, raw };
}

/** Only YouTube's auto-generated artist channels name the artist; an uploader is not one. */
function artist(channelTitle: string | undefined): string | null {
  if (channelTitle === undefined || !channelTitle.endsWith(TOPIC_SUFFIX)) return null;
  return cleanText(channelTitle.slice(0, -TOPIC_SUFFIX.length));
}

function tags(raw: readonly string[] | undefined): string[] {
  const cleaned = (raw ?? [])
    .map((tag) => cleanText(tag)?.toLowerCase())
    .filter((tag) => tag !== undefined && tag !== null);
  return [...new Set(cleaned)];
}

function description(raw: string | undefined): string | null {
  // Line breaks stay: they carry the tracklist and credits YouTube descriptions often hold.
  const text = raw?.trim() ?? "";
  if (text === "") return null;
  // The schema counts UTF-16 units; never cut an emoji (a surrogate pair) in half.
  const cut = text.slice(0, 2000);
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}

const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

function toTrack(
  video: ApiVideo,
  title: string,
  provenance: Omit<TrackInput["provenance"], "contentHash">,
): TrackInput {
  const views = video.statistics?.viewCount;
  const thumbnail = THUMBNAILS.map((size) => video.snippet.thumbnails[size]?.url).find(
    (url) => url !== undefined,
  );
  const record: Omit<TrackInput, "provenance"> = {
    schemaVersion: SCHEMA_VERSION,
    provider: ID,
    id: video.id,
    url: watchUrl(video.id),
    artist: artist(video.snippet.channelTitle),
    title,
    durationSec: parseIsoDuration(video.contentDetails.duration),
    // Views are a count of plays; never a popularity index (docs/03-schema.md).
    plays: views === undefined ? null : Number(views),
    popularity: null,
    isrcs: [],
    // videos.list only returns videos the key can see.
    availability: "available",
    publishedAt: video.snippet.publishedAt,
    license: license(video.status?.license),
    collection: null,
    tags: tags(video.snippet.tags),
    artworkUrl: thumbnail ?? null,
    // Metadata only: scrapeer never downloads audio or video.
    downloadable: false,
    description: description(video.snippet.description),
  };
  return {
    ...record,
    provenance: { ...provenance, contentHash: contentHash(record, TRACK_VOLATILE) },
  };
}

function apiUrl(videoId: string, apiKey: string): URL {
  const url = new URL("https://www.googleapis.com/youtube/v3/videos");
  url.searchParams.set("part", "snippet,contentDetails,statistics,status");
  url.searchParams.set("id", videoId);
  url.searchParams.set("key", apiKey);
  return url;
}

/**
 * The transport only sees a status; YouTube's 400 and 403 almost always mean the key is wrong,
 * spent for the day, or lacks the API, so say what to check.
 */
function apiFailure(error: ScrapeError): ScrapeError {
  if (error.kind === "auth_required") {
    return {
      ...error,
      message: `YouTube refused the key (403): today's quota may be used up, or YouTube Data API v3 is not enabled for it. Check ${KEY_ENV}.`,
      provider: ID,
    };
  }
  if (error.kind === "upstream_error" && error.message.endsWith(" answered 400.")) {
    return {
      ...error,
      kind: "auth_required",
      message: `YouTube rejected the request (400): ${KEY_ENV} may not be a valid API key.`,
      provider: ID,
    };
  }
  return { ...error, provider: ID };
}

export const youtube: Provider = {
  id: ProviderId.parse(ID),
  hosts: YOUTUBE_API.hosts,
  officialApi: YOUTUBE_API.officialApi,
  credentialEnv: KEY_ENV,
  capabilities: new Set(["track"]),
  // Closed until the terms gate is recorded as passed (ADR-020).
  policy: { export: false, reviewedAt: null, termsUrl: null },
  match: matchYouTubeUrl,

  async resolve(url: URL, ctx: Ctx): Promise<Result<Resource, ScrapeError>> {
    const ref = parseYouTubeUrl(url);
    if (ref === null)
      return err(failure("invalid_input", `Not a YouTube video link: ${redactUrl(url)}`, url));
    if (ctx.apiKey === undefined || ctx.apiKey === "") {
      return err(failure("auth_required", `Set ${KEY_ENV} to resolve YouTube links.`, url));
    }
    // One videos.list call: 1 of the 10,000 daily quota units.
    const response = await ctx.transport.get(apiUrl(ref.id, ctx.apiKey), {
      accept: "application/json",
      ...(ctx.signal === undefined ? {} : { signal: ctx.signal }),
    });
    if (!response.ok) return err(apiFailure(response.error));

    let data: unknown;
    try {
      data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(response.value.body));
    } catch {
      return err(
        failure("parse_failed", "YouTube answered with something that is not UTF-8 JSON.", url),
      );
    }
    const list = ApiVideoList.safeParse(data);
    if (!list.success)
      return err(failure("parse_failed", "YouTube videos.list JSON changed shape.", url));
    const video = list.data.items[0];
    if (video === undefined) {
      return err(
        failure(
          "not_found",
          "YouTube has no public video with that id; it may be private or deleted.",
          url,
        ),
      );
    }
    const title = cleanText(video.snippet.title);
    if (title === null) return err(failure("parse_failed", "YouTube video has no title.", url));
    const provenance = {
      sourceUrl: redactUrl(url),
      requestUrl: redactUrl(response.value.requestUrl),
      fetchedAt: response.value.fetchedAt,
      transport: "api" as const,
      rawHash: sha256(response.value.body),
      providerVersion: PROVIDER_VERSION,
    };
    const resource: ResourceInput = { kind: "track", track: toTrack(video, title, provenance) };
    const valid = Resource.safeParse(resource);
    if (!valid.success) {
      const issue = valid.error.issues[0];
      const where = issue === undefined ? "" : ` at ${issue.path.join(".")}`;
      return err(
        failure("validation_failed", `YouTube video did not map to a valid record${where}.`, url),
      );
    }
    return ok(valid.data);
  },
};
