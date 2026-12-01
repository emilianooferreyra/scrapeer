import type { Song } from './types';

/** Lowercase without accents, so "garcia" finds "García" and "cancion" finds "Canción". */
const fold = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Songs whose title, artist or album contain the query; a blank query matches nothing. */
export function matchSongs(songs: readonly Song[], query: string): Song[] {
  const needle = fold(query.trim());
  if (needle === '') return [];
  return songs.filter((song) => [song.name, song.artist, song.album].some((field) => fold(field).includes(needle)));
}
