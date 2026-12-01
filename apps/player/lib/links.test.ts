import { describe, expect, it } from 'vitest';
import { detectSource, type LinkSource } from './links';

const SOURCES: LinkSource[] = [
  { label: 'MusicBrainz', linkHosts: ['musicbrainz.org', 'www.musicbrainz.org'] },
  { label: 'YouTube', linkHosts: ['youtube.com', 'www.youtube.com', 'youtu.be'] },
];

describe('detectSource', () => {
  it.each([
    ['https://musicbrainz.org/release/b84ee12a-09ef-421b-82de-0441a926375b', 'MusicBrainz'],
    ['https://www.musicbrainz.org/recording/x', 'MusicBrainz'],
    ['  https://musicbrainz.org/release/x  ', 'MusicBrainz'],
    ['https://youtu.be/dQw4w9WgXcQ', 'YouTube'],
    ['https://www.YouTube.com/watch?v=dQw4w9WgXcQ', 'YouTube'],
    ['https://example.com/release/x', null],
    ['https://youtube.com.evil.com/watch?v=x', null],
    ['musicbrainz.org/release/x', null],
    ['ftp://musicbrainz.org/release/x', null],
    ['https:', null],
    ['', null],
  ])('%s: %s', (input, expected) => {
    expect(detectSource(input, SOURCES)).toBe(expected);
  });

  it('does not need the static URL.parse (missing before Safari 18 and Chrome 126)', () => {
    const parse = URL.parse;
    Reflect.deleteProperty(URL, 'parse');
    try {
      expect(detectSource('https://musicbrainz.org/release/x', SOURCES)).toBe('MusicBrainz');
      expect(detectSource('not a link', SOURCES)).toBeNull();
    } finally {
      Reflect.set(URL, 'parse', parse);
    }
  });
});
