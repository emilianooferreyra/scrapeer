import type { z } from "zod";
import type { ScrapeError } from "../../core/errors";
import { contentHash, sha256 } from "../../core/hash";
import { cleanText } from "../../core/normalize";
import type { Ctx, Provider } from "../../core/provider";
import { redactUrl } from "../../core/redact";
import { err, ok, type Result } from "../../core/result";
import {
  ProviderId,
  Resource,
  SCHEMA_VERSION,
  type Collection,
  type License,
  type Track,
} from "../../core/schema";
import { ApiPlaylistItemList, ApiPlaylistList, ApiVideoList, type ApiVideo } from "./api";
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
type CollectionInput = z.input<typeof Collection>;
type BaseProvenance = Omit<TrackInput["provenance"], "contentHash">;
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
const playlistUrl = (id: string) => `https://www.youtube.com/playlist?list=${id}`;
const VIDEO_PARTS = "snippet,contentDetails,statistics,status";
/** Playlist ids YouTube Music gives to albums. */
const ALBUM_PREFIX = "OLAK5uy_";

function withHash(record: Omit<TrackInput, "provenance">, provenance: BaseProvenance): TrackInput {
  return {
    ...record,
    provenance: { ...provenance, contentHash: contentHash(record, TRACK_VOLATILE) },
  };
}

function toTrack(
  video: ApiVideo,
  title: string | null,
  provenance: BaseProvenance,
  collection: TrackInput["collection"] = null,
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
    collection,
    tags: tags(video.snippet.tags),
    artworkUrl: thumbnail ?? null,
    // Metadata only: scrapeer never downloads audio or video.
    downloadable: false,
    description: description(video.snippet.description),
  };
  return withHash(record, provenance);
}

/**
 * A playlist entry videos.list did not return: private or deleted. It keeps its place; the
 * title the playlist shows ("Private video") is a placeholder, not data, so it is null too.
 */
function unavailableTrack(
  videoId: string,
  collection: TrackInput["collection"],
  provenance: BaseProvenance,
): TrackInput {
  return withHash(
    {
      schemaVersion: SCHEMA_VERSION,
      provider: ID,
      id: videoId,
      url: watchUrl(videoId),
      artist: null,
      title: null,
      durationSec: null,
      plays: null,
      popularity: null,
      isrcs: [],
      availability: "unavailable",
      publishedAt: null,
      license: null,
      collection,
      tags: [],
      artworkUrl: null,
      downloadable: false,
      description: null,
    },
    provenance,
  );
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

type Fetched<T> = { readonly data: T; readonly provenance: BaseProvenance };

/** One Data API call (1 quota unit for each endpoint used here), parsed with its schema. */
async function fetchJson<T>(
  ctx: Ctx,
  apiKey: string,
  endpoint: string,
  params: Readonly<Record<string, string>>,
  schema: z.ZodType<T>,
  source: URL,
): Promise<Result<Fetched<T>, ScrapeError>> {
  const request = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  for (const [name, value] of Object.entries(params)) request.searchParams.set(name, value);
  request.searchParams.set("key", apiKey);
  const response = await ctx.transport.get(request, {
    accept: "application/json",
    ...(ctx.signal === undefined ? {} : { signal: ctx.signal }),
  });
  if (!response.ok) return err(apiFailure(response.error));
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(response.value.body));
  } catch {
    return err(
      failure("parse_failed", "YouTube answered with something that is not UTF-8 JSON.", source),
    );
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return err(failure("parse_failed", `YouTube ${endpoint}.list JSON changed shape.`, source));
  }
  return ok({
    data: parsed.data,
    provenance: {
      sourceUrl: redactUrl(source),
      requestUrl: redactUrl(response.value.requestUrl),
      fetchedAt: response.value.fetchedAt,
      transport: "api",
      rawHash: sha256(response.value.body),
      providerVersion: PROVIDER_VERSION,
    },
  });
}

function validated(resource: ResourceInput, url: URL): Result<Resource, ScrapeError> {
  const valid = Resource.safeParse(resource);
  if (valid.success) return ok(valid.data);
  const issue = valid.error.issues[0];
  const where = issue === undefined ? "" : ` at ${issue.path.join(".")}`;
  return err(
    failure("validation_failed", `YouTube data did not map to a valid record${where}.`, url),
  );
}

async function resolveVideo(
  id: string,
  url: URL,
  ctx: Ctx,
  apiKey: string,
): Promise<Result<Resource, ScrapeError>> {
  // One videos.list call: 1 of the 10,000 daily quota units.
  const fetched = await fetchJson(
    ctx,
    apiKey,
    "videos",
    { part: VIDEO_PARTS, id },
    ApiVideoList,
    url,
  );
  if (!fetched.ok) return fetched;
  const video = fetched.value.data.items[0];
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
  return validated({ kind: "track", track: toTrack(video, title, fetched.value.provenance) }, url);
}

/**
 * The first page of a playlist (up to 50 entries) in its order: playlists.list for the title,
 * playlistItems.list for the entries, videos.list for their details. 3 quota units.
 */
async function resolvePlaylist(
  id: string,
  url: URL,
  ctx: Ctx,
  apiKey: string,
): Promise<Result<Resource, ScrapeError>> {
  const listed = await fetchJson(
    ctx,
    apiKey,
    "playlists",
    { part: "snippet,contentDetails", id },
    ApiPlaylistList,
    url,
  );
  if (!listed.ok) return listed;
  const meta = listed.value.data.items[0];
  if (meta === undefined) {
    return err(
      failure(
        "not_found",
        "YouTube has no public playlist with that id; it may be private, or a Mix that exists only in the player.",
        url,
      ),
    );
  }
  const title = cleanText(meta.snippet.title);
  if (title === null) return err(failure("parse_failed", "YouTube playlist has no title.", url));

  const page = await fetchJson(
    ctx,
    apiKey,
    "playlistItems",
    { part: "snippet,contentDetails,status", playlistId: id, maxResults: "50" },
    ApiPlaylistItemList,
    url,
  );
  if (!page.ok) return page;
  const entries = page.value.data.items;

  let found = new Map<string, ApiVideo>();
  let detailsProvenance: BaseProvenance = page.value.provenance;
  if (entries.length > 0) {
    const ids = entries.map((entry) => entry.contentDetails.videoId).join(",");
    const details = await fetchJson(
      ctx,
      apiKey,
      "videos",
      { part: VIDEO_PARTS, id: ids },
      ApiVideoList,
      url,
    );
    if (!details.ok) return details;
    found = new Map(details.value.data.items.map((video) => [video.id, video]));
    detailsProvenance = details.value.provenance;
  }

  const items: TrackInput[] = [];
  for (const entry of entries) {
    const place = { id, position: entry.snippet.position + 1 };
    const video = found.get(entry.contentDetails.videoId);
    items.push(
      video === undefined
        ? unavailableTrack(entry.contentDetails.videoId, place, page.value.provenance)
        : toTrack(
            video,
            // One untitled video must not sink the playlist: the entry's title, else null.
            cleanText(video.snippet.title) ?? cleanText(entry.snippet.title),
            detailsProvenance,
            place,
          ),
    );
  }
  const token = page.value.data.nextPageToken;
  // YouTube Music albums are playlists with this prefix; only they have an artist (Topic channel).
  const isAlbum = id.startsWith(ALBUM_PREFIX);

  const collection: Omit<CollectionInput, "provenance"> = {
    schemaVersion: SCHEMA_VERSION,
    provider: ID,
    id,
    url: playlistUrl(id),
    title,
    type: isAlbum ? "album" : "playlist",
    // A playlist's owner is whoever made the list, not the artist.
    artist: isAlbum ? artist(meta.snippet.channelTitle) : null,
    license: null,
    trackCount: meta.contentDetails.itemCount,
  };
  return validated(
    {
      kind: "collection",
      collection: {
        ...collection,
        provenance: {
          ...listed.value.provenance,
          contentHash: contentHash(
            { ...collection, tracks: items.map((item) => item.provenance.contentHash) },
            ["provenance"],
          ),
        },
      },
      page: { items, nextCursor: token === undefined || token === "" ? null : token },
    },
    url,
  );
}

export const youtube: Provider = {
  id: ProviderId.parse(ID),
  hosts: YOUTUBE_API.hosts,
  officialApi: YOUTUBE_API.officialApi,
  credentialEnv: KEY_ENV,
  capabilities: new Set(["track", "collection"]),
  // Closed until the terms gate is recorded as passed (ADR-020).
  policy: { export: false, reviewedAt: null, termsUrl: null },
  match: matchYouTubeUrl,

  async resolve(url: URL, ctx: Ctx): Promise<Result<Resource, ScrapeError>> {
    const ref = parseYouTubeUrl(url);
    if (ref === null) {
      return err(
        failure("invalid_input", `Not a YouTube video or playlist link: ${redactUrl(url)}`, url),
      );
    }
    if (ctx.apiKey === undefined || ctx.apiKey === "") {
      return err(failure("auth_required", `Set ${KEY_ENV} to resolve YouTube links.`, url));
    }
    return ref.kind === "video"
      ? resolveVideo(ref.id, url, ctx, ctx.apiKey)
      : resolvePlaylist(ref.id, url, ctx, ctx.apiKey);
  },
};
