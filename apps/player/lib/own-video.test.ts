import { describe, expect, it } from 'vitest';
import { ownVideo } from './own-video';

describe('ownVideo', () => {
  it('a song resolved from a YouTube link plays that same video, with no search', () => {
    expect(
      ownVideo({ name: 'Never Gonna Give You Up', duration: 214, sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })
    ).toStrictEqual({
      videoId: 'dQw4w9WgXcQ',
      title: 'Never Gonna Give You Up',
      durationSec: 214,
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      exact: true,
    });
  });

  it('a song from another source has no video of its own', () => {
    expect(
      ownVideo({ name: 'Nude', duration: 255, sourceUrl: 'https://musicbrainz.org/recording/26244520-0e1d-4d42-b101-ce6b83299d33' })
    ).toBeNull();
  });
});
