/** What a YouTube link points to. Playlists join in the next task. */
export type YouTubeRef = { readonly kind: "video"; readonly id: string };

const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"]);
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
/** Path forms that carry the id as their second segment: /shorts/ID, /embed/ID, /live/ID. */
const ID_PATHS = new Set(["shorts", "embed", "live"]);

const video = (id: string | null | undefined): YouTubeRef | null =>
  id !== null && id !== undefined && VIDEO_ID.test(id) ? { kind: "video", id } : null;

/** Pure, no network: which video a link names, or null when it is not a YouTube video link. */
export function parseYouTubeUrl(url: URL): YouTubeRef | null {
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const segments = url.pathname.split("/").filter((segment) => segment !== "");
  if (url.hostname === "youtu.be") return segments.length === 1 ? video(segments[0]) : null;
  if (!HOSTS.has(url.hostname)) return null;
  if (segments.length === 1 && segments[0] === "watch") return video(url.searchParams.get("v"));
  const [first, id] = segments;
  if (segments.length === 2 && first !== undefined && ID_PATHS.has(first)) return video(id);
  return null;
}

export const matchYouTubeUrl = (url: URL): boolean => parseYouTubeUrl(url) !== null;
