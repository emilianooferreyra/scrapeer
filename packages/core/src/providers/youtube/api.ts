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
