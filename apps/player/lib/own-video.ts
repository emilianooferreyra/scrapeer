import { parseYouTubeUrl, type YouTubeMatch } from '@scrapeer/core';
import type { Song } from './types';

/**
 * A song resolved from a YouTube link already is its video: play that one, without spending
 * 101 quota units on a search that could pick another upload.
 */
export function ownVideo(song: Pick<Song, 'name' | 'duration' | 'sourceUrl'>): YouTubeMatch | null {
  const url = URL.parse(song.sourceUrl);
  const ref = url === null ? null : parseYouTubeUrl(url);
  if (ref === null) return null;
  return {
    videoId: ref.id,
    title: song.name,
    durationSec: song.duration > 0 ? song.duration : null,
    url: song.sourceUrl,
    exact: true,
  };
}
