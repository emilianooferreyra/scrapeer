/** What the player shows: one row of the track table. Built from a scrapeer Track. */
export type Song = {
  /** Unique within the library: the recording MBID plus its position, since an album can repeat a recording. */
  id: string;
  name: string;
  artist: string;
  album: string;
  /** Seconds; 0 when the source does not know it. */
  duration: number;
  imageUrl: string | null;
  sourceUrl: string;
  /** Display name of the source the row came from ("MusicBrainz", "YouTube"). */
  source: string;
  isrcs: string[];
};

/** A resolved link in the library: an album, or a single recording. */
export type Playlist = {
  id: string;
  name: string;
  artist: string;
  kind: 'album' | 'playlist' | 'track';
  coverUrl: string | null;
  sourceUrl: string;
  /** Display name of the source, from the service. */
  source: string;
};

export type PlaylistWithSongs = Playlist & {
  /** Set when the source has more pages than were fetched: the export is partial. */
  notice: string | null;
  /** False while the source's terms review is pending (ADR-020): no CSV or JSON. */
  exportable: boolean;
  songs: Song[];
  trackCount: number;
  duration: number;
};

/** How the player names each kind of entry. */
export const KIND_LABEL: Record<Playlist['kind'], string> = {
  album: 'Álbum',
  playlist: 'Playlist',
  track: 'Track',
};
