import { z } from "zod";

/** The parts of a videos.list item scrapeer maps; anything else YouTube adds is ignored. */
const Thumbnail = z.object({ url: z.url() });

export const ApiVideo = z.object({
  id: z.string(),
  snippet: z.object({
    publishedAt: z.string(),
    title: z.string(),
    description: z.string().optional(),
    channelTitle: z.string().optional(),
    tags: z.array(z.string()).optional(),
    thumbnails: z.partialRecord(
      z.enum(["default", "medium", "high", "standard", "maxres"]),
      Thumbnail,
    ),
  }),
  contentDetails: z.object({ duration: z.string() }),
  statistics: z.object({ viewCount: z.string().regex(/^\d+$/).optional() }).optional(),
  status: z.object({ license: z.string().optional() }).optional(),
});
export type ApiVideo = z.infer<typeof ApiVideo>;

export const ApiVideoList = z.object({ items: z.array(ApiVideo) });

/** playlists.list: the title and how many entries the playlist holds. */
export const ApiPlaylistList = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      snippet: z.object({ title: z.string(), channelTitle: z.string().optional() }),
      contentDetails: z.object({ itemCount: z.number().int().nonnegative() }),
    }),
  ),
});

/** One playlistItems.list entry; private and deleted videos still appear, with a placeholder title. */
export const ApiPlaylistItem = z.object({
  snippet: z.object({ title: z.string(), position: z.number().int().nonnegative() }),
  contentDetails: z.object({ videoId: z.string() }),
  status: z.object({ privacyStatus: z.string().optional() }).optional(),
});
export type ApiPlaylistItem = z.infer<typeof ApiPlaylistItem>;

export const ApiPlaylistItemList = z.object({
  items: z.array(ApiPlaylistItem),
  nextPageToken: z.string().optional(),
});
