import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { ScrapeError } from "../../core/errors";
import { silentLogger } from "../../core/logger";
import { ok, type Result } from "../../core/result";
import type { HttpTransport, TransportResponse } from "../../core/transport/http";
import { ApiPlaylistItemList, ApiVideoList } from "./api";
import { youtube } from "./provider";

const KEY = "AIzaFakeKeyForTests-0123456789";
const LIST = "PLL9Parfa6DABWByW3Gv5qrpekf6Eg1G7s";
const LINK = `https://www.youtube.com/playlist?list=${LIST}`;
/** Recorded from the real API (42 public videos, one page); the owner's channel is anonymized. */
const fixture = (part: string) =>
  readFileSync(
    new URL(`../../../fixtures/youtube/playlist-green-velvet${part}.json`, import.meta.url),
    "utf8",
  );
const PLAYLIST = fixture("");
const ITEMS = fixture("-items");
const VIDEOS = fixture("-videos");
const items = () => ApiPlaylistItemList.parse(JSON.parse(ITEMS));
const videos = () => ApiVideoList.parse(JSON.parse(VIDEOS));

type Bodies = { playlists?: string; playlistItems?: string; videos?: string };

async function resolve(bodies: Bodies = {}, link = LINK) {
  const answers = { playlists: PLAYLIST, playlistItems: ITEMS, videos: VIDEOS, ...bodies };
  const get = vi.fn<HttpTransport["get"]>(
    async (url): Promise<Result<TransportResponse, ScrapeError>> => {
      const endpoint = url.pathname.split("/").at(-1);
      const body =
        endpoint === "playlists"
          ? answers.playlists
          : endpoint === "playlistItems"
            ? answers.playlistItems
            : answers.videos;
      return ok({
        status: 200,
        requestUrl: url,
        finalUrl: url,
        headers: new Headers({ "content-type": "application/json" }),
        body: new TextEncoder().encode(body),
        fetchedAt: "2026-12-01T17:04:00.000Z",
        access: "official_api",
      });
    },
  );
  const result = await youtube.resolve(new URL(link), {
    transport: { id: "http", get },
    logger: silentLogger,
    apiKey: KEY,
  });
  return { result, get };
}

async function playlist(bodies?: Bodies, link?: string) {
  const { result, get } = await resolve(bodies, link);
  if (!result.ok || result.value.kind !== "collection") throw new Error(JSON.stringify(result));
  return { ...result.value, get };
}

const endpoints = (get: ReturnType<typeof vi.fn<HttpTransport["get"]>>) =>
  get.mock.calls.map(([url]) => url.pathname.split("/").at(-1));

describe("youtube.resolve of a playlist", () => {
  it("resolves the first page in playlist order, with 3 quota units", async () => {
    const { collection, page, get } = await playlist();
    expect(collection).toMatchObject({
      provider: "youtube",
      id: LIST,
      url: LINK,
      title: "The Chapters of Green Velvet",
      type: "playlist",
      artist: null,
      license: null,
      trackCount: 42,
    });
    expect(page.items).toHaveLength(42);
    expect(page.items.map((track) => track.collection?.position)).toStrictEqual(
      Array.from({ length: 42 }, (_, index) => index + 1),
    );
    expect(page.nextCursor).toBeNull();
    expect(page.items[0]).toMatchObject({
      id: "D7-DIrje0Fw",
      url: "https://www.youtube.com/watch?v=D7-DIrje0Fw",
      title: "Green Velvet & Patrick Topping - Voicemail",
      availability: "available",
      popularity: null,
      collection: { id: LIST, position: 1 },
    });
    expect(page.items.every((track) => typeof track.plays === "number")).toBe(true);

    // playlists.list + playlistItems.list + videos.list: 1 unit each.
    expect(endpoints(get)).toStrictEqual(["playlists", "playlistItems", "videos"]);
    const [, listed, detailed] = get.mock.calls.map(([url]) => url.searchParams);
    expect(listed?.get("playlistId")).toBe(LIST);
    expect(listed?.get("maxResults")).toBe("50");
    expect(listed?.has("pageToken")).toBe(false);
    expect(detailed?.get("id")).toBe(
      items()
        .items.map((item) => item.contentDetails.videoId)
        .join(","),
    );
  });

  it("never puts the key in the record", async () => {
    const { collection, page } = await playlist();
    expect(JSON.stringify({ collection, page })).not.toContain(KEY);
    expect(new URL(collection.provenance.requestUrl).searchParams.has("key")).toBe(false);
  });

  it("a further page becomes nextCursor", async () => {
    const { page } = await playlist({
      playlistItems: JSON.stringify({ ...items(), nextPageToken: "CDIQAA" }),
    });
    expect(page.nextCursor).toBe("CDIQAA");
  });

  it("a private or deleted video keeps its place, as unavailable", async () => {
    const list = items();
    const hidden = list.items.slice(1, 3).map((item) => item.contentDetails.videoId);
    const changed = list.items.map((item, index) =>
      index === 1
        ? {
            ...item,
            snippet: { ...item.snippet, title: "Private video" },
            status: { privacyStatus: "private" },
          }
        : index === 2
          ? {
              ...item,
              snippet: { ...item.snippet, title: "Deleted video" },
              status: { privacyStatus: "privacyStatusUnspecified" },
            }
          : item,
    );
    const { page } = await playlist({
      playlistItems: JSON.stringify({ ...list, items: changed }),
      videos: JSON.stringify({
        items: videos().items.filter((video) => !hidden.includes(video.id)),
      }),
    });
    expect(page.items).toHaveLength(42);
    expect(page.items[1]).toMatchObject({
      id: hidden[0],
      // YouTube's placeholder is not the video's title: missing data is null (AGENTS.md).
      title: null,
      availability: "unavailable",
      artist: null,
      durationSec: null,
      plays: null,
      publishedAt: null,
      license: null,
      artworkUrl: null,
      collection: { id: LIST, position: 2 },
    });
    expect(page.items[2]).toMatchObject({ title: null, availability: "unavailable" });
    expect(page.items[3]?.availability).toBe("available");
  });

  it("an empty nextPageToken means there is no further page", async () => {
    const { page } = await playlist({
      playlistItems: JSON.stringify({ ...items(), nextPageToken: "" }),
    });
    expect(page.nextCursor).toBeNull();
  });

  it("an untitled video takes the playlist entry's title; with neither, its title is null", async () => {
    const list = videos();
    const blank = list.items.map((video, index) =>
      index < 2 ? { ...video, snippet: { ...video.snippet, title: "  " } } : video,
    );
    const entries = items();
    const changed = entries.items.map((item, index) =>
      index === 1 ? { ...item, snippet: { ...item.snippet, title: " " } } : item,
    );
    const { page } = await playlist({
      videos: JSON.stringify({ items: blank }),
      playlistItems: JSON.stringify({ ...entries, items: changed }),
    });
    expect(page.items).toHaveLength(42);
    expect(page.items[0]).toMatchObject({
      title: "Green Velvet & Patrick Topping - Voicemail",
      availability: "available",
    });
    expect(page.items[1]).toMatchObject({ title: null, availability: "available" });
  });

  it("a YouTube Music album (OLAK5uy_) is an album, by the artist of its Topic channel", async () => {
    const album = "OLAK5uy_m3RUSrG0RAPj6mwVmXxQOpAKU9XjWQJmQ";
    const { collection } = await playlist(
      {
        playlists: JSON.stringify({
          items: [
            {
              id: album,
              snippet: { title: "Whatever", channelTitle: "Green Velvet - Topic" },
              contentDetails: { itemCount: 42 },
            },
          ],
        }),
      },
      `https://music.youtube.com/playlist?list=${album}`,
    );
    expect(collection).toMatchObject({ id: album, type: "album", artist: "Green Velvet" });
  });

  it("a playlist keeps no artist, even when its owner is a Topic channel", async () => {
    const { collection } = await playlist({
      playlists: JSON.stringify({
        items: [
          {
            id: LIST,
            snippet: { title: "Mix", channelTitle: "Green Velvet - Topic" },
            contentDetails: { itemCount: 42 },
          },
        ],
      }),
    });
    expect(collection).toMatchObject({ type: "playlist", artist: null });
  });

  it("a playlist YouTube does not return is not_found, after one call", async () => {
    const { result, get } = await resolve({ playlists: JSON.stringify({ items: [] }) });
    expect(result).toMatchObject({ ok: false, error: { kind: "not_found", provider: "youtube" } });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("an empty playlist needs no videos call", async () => {
    const { page, get } = await playlist({ playlistItems: JSON.stringify({ items: [] }) });
    expect(page.items).toStrictEqual([]);
    expect(endpoints(get)).toStrictEqual(["playlists", "playlistItems"]);
  });
});
