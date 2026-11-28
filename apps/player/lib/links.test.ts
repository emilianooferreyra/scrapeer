import { describe, expect, it } from 'vitest';
import { isMusicBrainzLink } from './links';

describe('isMusicBrainzLink', () => {
  it.each([
    ['https://musicbrainz.org/release/b84ee12a-09ef-421b-82de-0441a926375b', true],
    ['https://www.musicbrainz.org/recording/x', true],
    ['  https://musicbrainz.org/release/x  ', true],
    ['https://example.com/release/x', false],
    ['musicbrainz.org/release/x', false],
    ['https:', false],
    ['', false],
  ])('%s: %s', (input, expected) => {
    expect(isMusicBrainzLink(input)).toBe(expected);
  });

  it('does not need the static URL.parse (missing before Safari 18 and Chrome 126)', () => {
    const parse = URL.parse;
    Reflect.deleteProperty(URL, 'parse');
    try {
      expect(isMusicBrainzLink('https://musicbrainz.org/release/x')).toBe(true);
      expect(isMusicBrainzLink('not a link')).toBe(false);
    } finally {
      Reflect.set(URL, 'parse', parse);
    }
  });
});
