import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { ScrapeError } from "./core/errors";
import { err, ok, type Result } from "./core/result";
import type { HttpTransport, TransportResponse } from "./core/transport/http";
import { musicbrainz } from "./providers/musicbrainz/provider";
import { youtube } from "./providers/youtube/provider";
import { checkExport, createScrapeer, SOURCES, sourceLabel } from "./service";

const IN_RAINBOWS = "https://musicbrainz.org/release/200f0a5a-41c4-49f3-b997-1ef5f975f060";
const release = readFileSync(
  new URL("../fixtures/musicbrainz/release-in-rainbows.json", import.meta.url),
  "utf8",
);

function reply(url: URL): Result<TransportResponse, ScrapeError> {
  return ok({
    status: 200,
    requestUrl: url,
    finalUrl: url,
    headers: new Headers({ "content-type": "application/json" }),
    body: new TextEncoder().encode(release),
    fetchedAt: "2026-11-27T22:06:51.312Z",
    access: "official_api",
  });
}

const busy = (retryAfterSec?: number): Result<TransportResponse, ScrapeError> =>
  err({
    kind: "rate_limited",
    message: "MusicBrainz is busy.",
    ...(retryAfterSec === undefined ? {} : { retryAfterSec }),
  });

function setup(...answers: ((url: URL) => Result<TransportResponse, ScrapeError>)[]) {
  const get = vi.fn<HttpTransport["get"]>(async (url) => {
    const next = answers.shift() ?? reply;
    return next(url);
  });
  const sleep = vi.fn<(ms: number, signal?: AbortSignal) => Promise<void>>(async () => undefined);
  const scrapeer = createScrapeer({ transport: { id: "http", get }, sleep });
  return { scrapeer, get, sleep };
}

describe("createScrapeer().resolve", () => {
  it("resolves a MusicBrainz release link into its album, in order", async () => {
    const { scrapeer } = setup();
    const result = await scrapeer.resolve(`  ${IN_RAINBOWS}  `);
    if (!result.ok || result.value.kind !== "collection") throw new Error("expected an album");
    expect(result.value.collection.title).toBe("In Rainbows");
    expect(result.value.page.items.map((track) => track.collection?.position)).toStrictEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
  });

  it("rejects text that is not a link, without touching the network", async () => {
    const { scrapeer, get } = setup();
    expect(await scrapeer.resolve("in rainbows")).toStrictEqual({
      ok: false,
      error: { kind: "invalid_input", message: "That is not a link." },
    });
    expect(get).not.toHaveBeenCalled();
  });

  it("rejects a link no provider handles, without touching the network", async () => {
    const { scrapeer, get } = setup();
    expect(await scrapeer.resolve("https://open.spotify.com/album/1")).toStrictEqual({
      ok: false,
      error: {
        kind: "unsupported",
        message:
          "For now only MusicBrainz release or recording links and YouTube video or playlist links work.",
      },
    });
    expect(get).not.toHaveBeenCalled();
  });

  it("retries a rate-limited lookup once, after the wait the source asks for", async () => {
    const { scrapeer, get, sleep } = setup(() => busy(2));
    const result = await scrapeer.resolve(IN_RAINBOWS);
    expect(result.ok).toBe(true);
    expect(get).toHaveBeenCalledTimes(2);
    expect(sleep.mock.calls.map(([ms]) => ms)).toStrictEqual([2000]);
  });

  it("waits 1 s without Retry-After and never more than 5 s", async () => {
    const short = setup(() => busy());
    await short.scrapeer.resolve(IN_RAINBOWS);
    const long = setup(() => busy(120));
    await long.scrapeer.resolve(IN_RAINBOWS);
    const waits = [short, long].map(({ sleep }) => sleep.mock.calls.map(([ms]) => ms));
    expect(waits).toStrictEqual([[1000], [5000]]);
  });

  it("gives up after the one retry and returns the rate limit", async () => {
    const { scrapeer, get } = setup(
      () => busy(),
      () => busy(3),
    );
    const result = await scrapeer.resolve(IN_RAINBOWS);
    expect(result).toMatchObject({ ok: false, error: { kind: "rate_limited", retryAfterSec: 3 } });
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("stops waiting and does not retry when the caller cancels during the wait", async () => {
    const get = vi.fn<HttpTransport["get"]>(async () => busy(5));
    const scrapeer = createScrapeer({ transport: { id: "http", get } });
    const controller = new AbortController();
    const started = Date.now();
    const pending = scrapeer.resolve(IN_RAINBOWS, { signal: controller.signal });
    setTimeout(() => controller.abort(), 20);
    expect(await pending).toStrictEqual({
      ok: false,
      error: { kind: "network_error", message: "The lookup was cancelled." },
    });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("passes the caller's signal to the wait", async () => {
    const { scrapeer, sleep } = setup(() => busy(1));
    const { signal } = new AbortController();
    await scrapeer.resolve(IN_RAINBOWS, { signal });
    expect(sleep.mock.calls).toStrictEqual([[1000, signal]]);
  });

  it("does not retry a source whose lookups spend quota (YouTube)", async () => {
    const get = vi.fn<HttpTransport["get"]>(async () => busy(1));
    const sleep = vi.fn<(ms: number, signal?: AbortSignal) => Promise<void>>(async () => undefined);
    const scrapeer = createScrapeer({
      transport: { id: "http", get },
      sleep,
      env: { SCRAPEER_YOUTUBE_API_KEY: "test-key" },
    });
    const result = await scrapeer.resolve("https://youtu.be/dQw4w9WgXcQ");
    expect(result).toMatchObject({ ok: false, error: { kind: "rate_limited" } });
    expect(get).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("does not retry other errors", async () => {
    const { scrapeer, get, sleep } = setup(() =>
      err({ kind: "not_found", message: "No such release." }),
    );
    const result = await scrapeer.resolve(IN_RAINBOWS);
    expect(result).toMatchObject({ ok: false, error: { kind: "not_found" } });
    expect(get).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });
});

const video = readFileSync(
  new URL("../fixtures/youtube/video-rick-astley.json", import.meta.url),
  "utf8",
);

function youtubeSetup(env: Record<string, string | undefined>) {
  const get = vi.fn<HttpTransport["get"]>(async (url) =>
    ok({
      status: 200,
      requestUrl: url,
      finalUrl: url,
      headers: new Headers({ "content-type": "application/json" }),
      body: new TextEncoder().encode(video),
      fetchedAt: "2026-12-01T15:00:00.000Z",
      access: "official_api",
    }),
  );
  return { get, scrapeer: createScrapeer({ transport: { id: "http", get }, env }) };
}

describe("provider keys", () => {
  it("passes the provider's key from the environment, trimmed", async () => {
    const { get, scrapeer } = youtubeSetup({ SCRAPEER_YOUTUBE_API_KEY: " test-key \n" });
    const result = await scrapeer.resolve("https://youtu.be/dQw4w9WgXcQ");
    expect(result.ok).toBe(true);
    expect(get.mock.calls[0]?.[0].searchParams.get("key")).toBe("test-key");
  });

  it("without the variable the provider answers auth_required", async () => {
    const { get, scrapeer } = youtubeSetup({});
    const result = await scrapeer.resolve("https://youtu.be/dQw4w9WgXcQ");
    expect(!result.ok && result.error.kind).toBe("auth_required");
    expect(get).not.toHaveBeenCalled();
  });

  it("a MusicBrainz link never receives another provider's key", async () => {
    const { get, scrapeer } = youtubeSetup({ SCRAPEER_YOUTUBE_API_KEY: "test-key" });
    await scrapeer.resolve(IN_RAINBOWS);
    expect(get.mock.calls[0]?.[0].searchParams.has("key")).toBe(false);
  });
});

/** Which source the link patterns hint, and which provider actually takes the link. */
const hinted = (link: string) => {
  const url = new URL(link);
  const text = `${url.hostname.toLowerCase()}${url.pathname}${url.search}`;
  return (
    SOURCES.find(({ linkPatterns }) =>
      linkPatterns.some((pattern) => new RegExp(pattern).test(text)),
    )?.id ?? null
  );
};
const routed = (link: string) =>
  [musicbrainz, youtube].find((provider) => provider.match(new URL(link)))?.id ?? null;
describe("SOURCES", () => {
  it("names every source, its link hosts and the key it needs", () => {
    expect(SOURCES.map(({ id, label, keyEnv }) => [id, label, keyEnv])).toEqual([
      ["musicbrainz", "MusicBrainz", null],
      ["youtube", "YouTube", "SCRAPEER_YOUTUBE_API_KEY"],
    ]);
  });

  it("hints a link's source only when that source resolves it", () => {
    const links = [
      IN_RAINBOWS,
      "https://www.musicbrainz.org/recording/26244520-0e1d-4d42-b101-ce6b83299d33",
      "https://musicbrainz.org/artist/a74b1b7f-71a5-4011-9441-d0b5e4122711",
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s",
      "https://youtu.be/dQw4w9WgXcQ?si=abc",
      "https://m.youtube.com/shorts/dQw4w9WgXcQ",
      "https://music.youtube.com/watch?list=RD1&v=dQw4w9WgXcQ",
      "https://www.youtube.com/@RickAstleyYT",
      "https://www.youtube.com/playlist?list=PL590L5WQmH8fJ54F369BLDSqIwcs-TCfs",
      "https://www.youtube.com/playlist/?list=PL590L5WQmH8fJ54F369BLDSqIwcs-TCfs",
    ];
    expect(links.map(hinted)).toStrictEqual(links.map(routed));
    expect(links.map(hinted)).toStrictEqual([
      "musicbrainz",
      "musicbrainz",
      null,
      "youtube",
      "youtube",
      "youtube",
      "youtube",
      null,
      "youtube",
      "youtube",
    ]);
  });

  it("sourceLabel names a provider id, and falls back to the id itself", () => {
    expect(sourceLabel("youtube")).toBe("YouTube");
    expect(sourceLabel("somewhere")).toBe("somewhere");
  });
});

describe("checkExport (ADR-020)", () => {
  it("lets a source whose terms review passed export", async () => {
    const result = await setup().scrapeer.resolve(IN_RAINBOWS);
    if (!result.ok) throw new Error(result.error.message);
    expect(checkExport(result.value)).toStrictEqual({ ok: true, value: { unreviewed: false } });
    expect(checkExport(result.value, { allowUnreviewed: true })).toStrictEqual({
      ok: true,
      value: { unreviewed: false },
    });
  });

  it("refuses a source whose terms review is pending, unless allowed for development", async () => {
    const result = await youtubeSetup({ SCRAPEER_YOUTUBE_API_KEY: "test-key" }).scrapeer.resolve(
      "https://youtu.be/dQw4w9WgXcQ",
    );
    if (!result.ok) throw new Error(result.error.message);
    expect(checkExport(result.value)).toStrictEqual({
      ok: false,
      error: {
        kind: "unsupported",
        provider: "youtube",
        message:
          "YouTube data cannot be exported until its terms review is recorded (ADR-020); for local development, the CLI's --allow-unreviewed skips this.",
      },
    });
    expect(checkExport(result.value, { allowUnreviewed: true })).toStrictEqual({
      ok: true,
      value: { unreviewed: true },
    });
  });
});
