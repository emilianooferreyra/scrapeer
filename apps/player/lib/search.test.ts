import { describe, expect, it } from 'vitest';
import { matchSongs } from './search';
import type { Song } from './types';

const song = (name: string, artist: string, album: string): Song => ({
  id: `${album}:${name}`,
  name,
  artist,
  album,
  duration: 200,
  imageUrl: null,
  sourceUrl: 'https://musicbrainz.org/recording/x',
  source: 'MusicBrainz',
  isrcs: [],
});

const songs = [
  song('Speak to Me', 'Pink Floyd', 'The Dark Side of the Moon'),
  song('Money', 'Pink Floyd', 'The Dark Side of the Moon'),
  song('Nos siguen pegando abajo', 'Charly García', 'Clics modernos'),
  song('Canción animal', 'Soda Stereo', 'Canción animal'),
];

describe('matchSongs', () => {
  it('matches title, artist or album, ignoring case', () => {
    expect(matchSongs(songs, 'money').map((s) => s.name)).toEqual(['Money']);
    expect(matchSongs(songs, 'PINK').map((s) => s.name)).toEqual(['Speak to Me', 'Money']);
    expect(matchSongs(songs, 'clics').map((s) => s.name)).toEqual(['Nos siguen pegando abajo']);
  });

  it('ignores accents both ways', () => {
    expect(matchSongs(songs, 'garcia').map((s) => s.artist)).toEqual(['Charly García']);
    expect(matchSongs(songs, 'cancion').map((s) => s.name)).toEqual(['Canción animal']);
  });

  it('an empty or blank query matches nothing', () => {
    expect(matchSongs(songs, '')).toEqual([]);
    expect(matchSongs(songs, '   ')).toEqual([]);
  });

  it('treats regex characters as text', () => {
    expect(matchSongs(songs, '(')).toEqual([]);
  });
});
