import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { ScrapeError } from "../../core/errors";
import { silentLogger } from "../../core/logger";
import { err, ok, type Result } from "../../core/result";
import type { HttpTransport, TransportResponse } from "../../core/transport/http";
import { ApiVideoList } from "./api";
import { youtube } from "./provider";

const KEY = "AIzaFakeKeyForTests-0123456789";
const fixture = (name: string) =>
  readFileSync(new URL(`../../../fixtures/youtube/${name}`, import.meta.url), "utf8");

/** The first video of a fixture, typed through the same schema the provider uses. */
function video(name: string) {
  const first = ApiVideoList.parse(JSON.parse(fixture(name))).items[0];
  if (first === undefined) throw new Error(`${name} has no video`);
  return first;
}
const listOf = (item: ReturnType<typeof video>) => JSON.stringify({ items: [item] });

function answer(body: string) {
  return vi.fn<HttpTransport["get"]>(async (url): Promise<Result<TransportResponse, ScrapeError>> =>
    ok({
      status: 200,
      requestUrl: url,
      finalUrl: url,
      headers: new Headers({ "content-type": "application/json" }),
      body: new TextEncoder().encode(body),
      fetchedAt: "2026-12-01T15:00:00.000Z",
      access: "official_api",
    }),
  );
}

/** `null` resolves without a key. */
async function resolve(link: string, body: string, apiKey: string | null = KEY) {
  const get = answer(body);
  const result = await youtube.resolve(new URL(link), {
    transport: { id: "http", get },
    logger: silentLogger,
    ...(apiKey === null ? {} : { apiKey }),
  });
  return { result, get };
}

describe("youtube.match", () => {
  it("takes YouTube video links and nothing else", () => {
    expect(youtube.match(new URL("https://youtu.be/dQw4w9WgXcQ"))).toBe(true);
    expect(youtube.match(new URL("https://www.youtube.com/@RickAstleyYT"))).toBe(false);
    expect(youtube.match(new URL("https://musicbrainz.org/release/x"))).toBe(false);
  });
});

describe("youtube.resolve of a video", () => {
  it("maps the video to a track: views in plays, never in popularity", async () => {
    const { result, get } = await resolve(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s",
      fixture("video-rick-astley.json"),
    );
    if (!result.ok || result.value.kind !== "track") throw new Error(JSON.stringify(result));
    const { track } = result.value;
    const raw = video("video-rick-astley.json");
    expect(track).toMatchObject({
      provider: "youtube",
      id: "dQw4w9WgXcQ",
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      title: "Rick Astley - Never Gonna Give You Up (Official Video) (4K Remaster)",
      durationSec: 214,
      plays: Number(raw.statistics?.viewCount),
      popularity: null,
      isrcs: [],
      availability: "available",
      publishedAt: raw.snippet.publishedAt,
      license: { family: "all-rights-reserved", raw: "youtube" },
      collection: null,
      artworkUrl: raw.snippet.thumbnails.maxres?.url,
      downloadable: false,
    });
    expect(track.tags.every((tag) => tag === tag.toLowerCase())).toBe(true);
    expect(new Set(track.tags).size).toBe(track.tags.length);
    expect(track.description?.length).toBeLessThanOrEqual(2000);
    // One videos.list call: 1 quota unit.
    expect(get).toHaveBeenCalledTimes(1);
    const requested = get.mock.calls[0]?.[0];
    expect(requested?.pathname).toBe("/youtube/v3/videos");
    expect(requested?.searchParams.get("id")).toBe("dQw4w9WgXcQ");
    expect(requested?.searchParams.get("key")).toBe(KEY);
  });

  it("never puts the key in provenance or anywhere in the record", async () => {
    const { result } = await resolve(
      "https://youtu.be/dQw4w9WgXcQ",
      fixture("video-rick-astley.json"),
    );
    if (!result.ok) throw new Error(result.error.message);
    expect(JSON.stringify(result.value)).not.toContain(KEY);
    if (result.value.kind !== "track") throw new Error("expected a track");
    expect(new URL(result.value.track.provenance.requestUrl).searchParams.has("key")).toBe(false);
    expect(result.value.track.provenance).toMatchObject({
      transport: "api",
      sourceUrl: "https://youtu.be/dQw4w9WgXcQ",
    });
  });

  it("maps creativeCommon to a CC BY license", async () => {
    const { result } = await resolve(
      "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
      fixture("video-big-buck-bunny.json"),
    );
    if (!result.ok || result.value.kind !== "track") throw new Error("expected a track");
    expect(result.value.track.license).toEqual({
      family: "cc",
      code: "by",
      version: null,
      jurisdiction: null,
      url: null,
      raw: "creativeCommon",
    });
    expect(result.value.track.durationSec).toBe(635);
  });

  it("takes the artist only from an auto-generated Topic channel; otherwise it is unknown", async () => {
    const rick = await resolve("https://youtu.be/dQw4w9WgXcQ", fixture("video-rick-astley.json"));
    if (!rick.result.ok || rick.result.value.kind !== "track") throw new Error("expected a track");
    expect(rick.result.value.track.artist).toBeNull();

    const rickVideo = video("video-rick-astley.json");
    const topic = {
      ...rickVideo,
      snippet: { ...rickVideo.snippet, channelTitle: "Rick Astley - Topic" },
    };
    const fromTopic = await resolve("https://youtu.be/dQw4w9WgXcQ", listOf(topic));
    if (!fromTopic.result.ok || fromTopic.result.value.kind !== "track")
      throw new Error("expected a track");
    expect(fromTopic.result.value.track.artist).toBe("Rick Astley");
  });

  it("hidden view counts stay null", async () => {
    const hidden = { ...video("video-rick-astley.json"), statistics: {} };
    const { result } = await resolve("https://youtu.be/dQw4w9WgXcQ", listOf(hidden));
    if (!result.ok || result.value.kind !== "track") throw new Error("expected a track");
    expect(result.value.track.plays).toBeNull();
  });

  it("a private or deleted video is not_found", async () => {
    const { result } = await resolve(
      "https://youtu.be/dQw4w9WgXcQ",
      JSON.stringify({ kind: "youtube#videoListResponse", items: [] }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toMatchObject({ kind: "not_found", provider: "youtube" });
  });

  it("without a key it asks for one and does not call YouTube", async () => {
    const { result, get } = await resolve("https://youtu.be/dQw4w9WgXcQ", "{}", null);
    expect(result).toEqual({
      ok: false,
      error: {
        kind: "auth_required",
        message: "Set SCRAPEER_YOUTUBE_API_KEY to resolve YouTube links.",
        provider: "youtube",
        url: "https://youtu.be/dQw4w9WgXcQ",
      },
    });
    expect(get).not.toHaveBeenCalled();
  });

  it("a changed response shape is parse_failed", async () => {
    const { result } = await resolve(
      "https://youtu.be/dQw4w9WgXcQ",
      JSON.stringify({ items: [{ id: 3 }] }),
    );
    expect(!result.ok && result.error.kind).toBe("parse_failed");
  });
});

async function refused(error: ScrapeError) {
  const get = vi.fn<HttpTransport["get"]>(async () => err(error));
  return youtube.resolve(new URL("https://youtu.be/dQw4w9WgXcQ"), {
    transport: { id: "http", get },
    logger: silentLogger,
    apiKey: KEY,
  });
}

describe("youtube.resolve failures", () => {
  it("a video without a title is parse_failed, never an empty title", async () => {
    const item = video("video-rick-astley.json");
    const { result } = await resolve(
      "https://youtu.be/dQw4w9WgXcQ",
      listOf({ ...item, snippet: { ...item.snippet, title: "   " } }),
    );
    expect(result).toMatchObject({
      ok: false,
      error: { kind: "parse_failed", message: "YouTube video has no title.", provider: "youtube" },
    });
  });

  it.each([
    [
      "www.googleapis.com refused the request (403); it may need credentials.",
      "auth_required",
      "YouTube refused the key (403): today's quota may be used up, or YouTube Data API v3 is not enabled for it. Check SCRAPEER_YOUTUBE_API_KEY.",
    ],
    [
      "www.googleapis.com answered 400.",
      "upstream_error",
      "YouTube rejected the request (400): SCRAPEER_YOUTUBE_API_KEY may not be a valid API key.",
    ],
  ] as const)(
    "says what to check when YouTube refuses the key: %s",
    async (message, kind, says) => {
      expect(await refused({ kind, message })).toStrictEqual({
        ok: false,
        error: { kind: "auth_required", message: says, provider: "youtube" },
      });
    },
  );

  it("passes other upstream errors through", async () => {
    expect(
      await refused({ kind: "upstream_error", message: "www.googleapis.com answered 500." }),
    ).toStrictEqual({
      ok: false,
      error: {
        kind: "upstream_error",
        message: "www.googleapis.com answered 500.",
        provider: "youtube",
      },
    });
  });
});
