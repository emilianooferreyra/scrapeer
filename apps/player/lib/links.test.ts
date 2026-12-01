import { SOURCES } from '@scrapeer/core';
import { describe, expect, it } from 'vitest';
import { detectSource } from './links';

const RELEASE = 'https://musicbrainz.org/release/b84ee12a-09ef-421b-82de-0441a926375b';

describe('detectSource', () => {
  it.each([
    [RELEASE, 'MusicBrainz'],
    ['https://www.musicbrainz.org/recording/26244520-0e1d-4d42-b101-ce6b83299d33', 'MusicBrainz'],
    [`  ${RELEASE}  `, 'MusicBrainz'],
    ['https://youtu.be/dQw4w9WgXcQ', 'YouTube'],
    ['https://www.YouTube.com/watch?v=dQw4w9WgXcQ', 'YouTube'],
    ['https://www.youtube.com/@RickAstleyYT', null],
    ['https://www.youtube.com/playlist?list=PL590L5WQmH8fJ54F369BLDSqIwcs-TCfs', 'YouTube'],
    ['https://musicbrainz.org/release/x', null],
    ['https://example.com/release/x', null],
    ['https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ', null],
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
      expect(detectSource(RELEASE, SOURCES)).toBe('MusicBrainz');
      expect(detectSource('not a link', SOURCES)).toBeNull();
    } finally {
      Reflect.set(URL, 'parse', parse);
    }
  });
});
