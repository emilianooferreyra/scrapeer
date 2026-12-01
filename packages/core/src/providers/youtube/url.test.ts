import { describe, expect, it } from "vitest";
import { parseYouTubeUrl } from "./url";

const ID = "dQw4w9WgXcQ";

describe("parseYouTubeUrl", () => {
  it.each([
    [`https://www.youtube.com/watch?v=${ID}`],
    [`https://youtube.com/watch?v=${ID}&t=42s`],
    [`https://m.youtube.com/watch?v=${ID}`],
    [`https://music.youtube.com/watch?v=${ID}&feature=share`],
    [`https://youtu.be/${ID}`],
    [`https://youtu.be/${ID}?si=abc`],
    [`https://www.youtube.com/shorts/${ID}`],
    [`https://www.youtube.com/embed/${ID}`],
    [`https://www.youtube.com/live/${ID}`],
    [`http://www.youtube.com/watch?v=${ID}`],
  ])("%s is a video", (link) => {
    expect(parseYouTubeUrl(new URL(link))).toEqual({ kind: "video", id: ID });
  });

  it.each([
    [
      "https://www.youtube.com/playlist?list=PLL9Parfa6DABWByW3Gv5qrpekf6Eg1G7s",
      "PLL9Parfa6DABWByW3Gv5qrpekf6Eg1G7s",
    ],
    [
      "https://music.youtube.com/playlist?list=OLAK5uy_m3RUSrG0RAPj6mwVmXxQOpAKU9XjWQJmQ",
      "OLAK5uy_m3RUSrG0RAPj6mwVmXxQOpAKU9XjWQJmQ",
    ],
  ])("%s is a playlist", (link, id) => {
    expect(parseYouTubeUrl(new URL(link))).toEqual({ kind: "playlist", id });
  });

  it.each([["https://www.youtube.com/playlist"], ["https://www.youtube.com/playlist?list=x"]])(
    "%s is not a playlist link",
    (link) => {
      expect(parseYouTubeUrl(new URL(link))).toBeNull();
    },
  );

  it("a video inside a playlist is still that video", () => {
    expect(parseYouTubeUrl(new URL(`https://www.youtube.com/watch?v=${ID}&list=PL123`))).toEqual({
      kind: "video",
      id: ID,
    });
  });

  it.each([
    ["https://www.youtube.com/watch?v=short"],
    ["https://www.youtube.com/watch"],
    ["https://www.youtube.com/@RickAstleyYT"],
    ["https://www.youtube.com/"],
    [`https://youtu.be/${ID}/extra`],
    [`https://evil-youtube.com/watch?v=${ID}`],
    [`https://youtube.com.evil.com/watch?v=${ID}`],
    [`https://musicbrainz.org/recording/${ID}`],
    [`ftp://www.youtube.com/watch?v=${ID}`],
  ])("%s is not a video link", (link) => {
    expect(parseYouTubeUrl(new URL(link))).toBeNull();
  });
});
