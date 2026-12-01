import { connection } from 'next/server';
import {
  checkExport,
  exportResource,
  type ExportFile,
  type ExportFormat,
  createScrapeer,
  describeError,
  partialNotice,
  sourceLabel,
  type Resource,
  type Scrapeer,
  type Track,
} from '@scrapeer/core';
import { matchSongs } from './search';
import type { Playlist, PlaylistWithSongs, Song } from './types';

/** Shown for a track the source gives no title for (a private or deleted video). */
const UNTITLED = 'No disponible';

/**
 * The library is the set of links resolved in this server session, kept in memory.
 * Nothing is stored on disk yet: storage is still to be decided (no Postgres).
 */
type Entry = { playlist: PlaylistWithSongs; resource: Resource };
type Library = Map<string, Entry>;
const shared = globalThis as typeof globalThis & {
  scrapeerLibrary?: Library;
  scrapeerService?: Scrapeer;
};
const library: Library = (shared.scrapeerLibrary ??= new Map());

/**
 * The same service the CLI uses: links resolve and fail with the same messages. Kept on
 * globalThis like the library, so a dev reload does not start a second rate limiter.
 */
const scrapeer: Scrapeer = (shared.scrapeerService ??= createScrapeer());

function toSong(playlistId: string, track: Track, album: string, index: number): Song {
  return {
    // A recording can appear in several playlists and twice in one album: all three parts keep rows apart.
    id: `${playlistId}:${track.id}:${track.collection?.position ?? index + 1}`,
    name: track.title ?? UNTITLED,
    artist: track.artist ?? '',
    album,
    duration: track.durationSec ?? 0,
    imageUrl: track.artworkUrl,
    sourceUrl: track.url,
    source: sourceLabel(track.provider),
    isrcs: track.isrcs,
  };
}

function toPlaylist(resource: Resource): PlaylistWithSongs {
  if (resource.kind === 'collection') {
    const { collection, page } = resource;
    const songs = page.items.map((track, i) => toSong(collection.id, track, collection.title, i));
    return {
      id: collection.id,
      name: collection.title,
      artist: collection.artist ?? '',
      kind: collection.type,
      coverUrl: songs[0]?.imageUrl ?? null,
      sourceUrl: collection.url,
      source: sourceLabel(collection.provider),
      notice: partialNotice(resource),
      exportable: checkExport(resource).ok,
      songs,
      trackCount: songs.length,
      duration: songs.reduce((total, song) => total + song.duration, 0),
    };
  }
  const song = toSong(resource.track.id, resource.track, '', 0);
  return {
    id: resource.track.id,
    name: resource.track.title ?? UNTITLED,
    artist: song.artist,
    kind: 'track',
    coverUrl: resource.track.artworkUrl,
    sourceUrl: resource.track.url,
    source: song.source,
    notice: null,
    exportable: checkExport(resource).ok,
    songs: [song],
    trackCount: 1,
    duration: song.duration,
  };
}

export type ResolveOutcome = { ok: true; id: string } | { ok: false; message: string };

/** Resolves a pasted link through scrapeer and adds it to the library. */
export async function resolveLink(input: string): Promise<ResolveOutcome> {
  const result = await scrapeer.resolve(input);
  // The same line the CLI prints, so a failure reads the same on both surfaces.
  if (!result.ok) return { ok: false, message: describeError(result.error) };
  const playlist = toPlaylist(result.value);
  // The resource is kept too: exports come from it, not from the rows the player shows.
  library.set(playlist.id, { playlist, resource: result.value });
  return { ok: true, id: playlist.id };
}

export async function getPlaylists(): Promise<Playlist[]> {
  await connection();
  return [...library.values()]
    .reverse()
    .map(({ playlist: { songs, trackCount, duration, notice, ...playlist } }) => playlist);
}

export async function getPlaylistWithSongs(id: string): Promise<PlaylistWithSongs | null> {
  await connection();
  return library.get(id)?.playlist ?? null;
}

/** Library tracks matching a title, artist or album, newest album first. */
export async function searchSongs(query: string): Promise<Song[]> {
  await connection();
  const songs = [...library.values()].reverse().flatMap(({ playlist }) => playlist.songs);
  return matchSongs(songs, query);
}

export type ExportOutcome =
  | { ok: true; file: ExportFile }
  | { ok: false; status: 403 | 404; message: string };

/**
 * The same file `scrapeer resolve --format` saves, for a link already in the library. The
 * player has no --allow-unreviewed: a source whose terms review is pending does not export.
 */
export function getExport(id: string, format: ExportFormat): ExportOutcome {
  const entry = library.get(id);
  if (!entry) return { ok: false, status: 404, message: 'Not in the library.' };
  const allowed = checkExport(entry.resource);
  if (!allowed.ok) return { ok: false, status: 403, message: describeError(allowed.error) };
  return { ok: true, file: exportResource(entry.resource, format) };
}

/** A song already in the library; the YouTube search only runs for these. */
export function findSong(id: string): Song | null {
  for (const { playlist } of library.values()) {
    const song = playlist.songs.find((candidate) => candidate.id === id);
    if (song) return song;
  }
  return null;
}
