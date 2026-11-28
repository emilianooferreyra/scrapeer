'use client';

import { usePlayback } from '@/app/playback-context';
import type { Song } from '@/lib/types';

/** Starts the album from its first track. */
export function PlayAll({ songs, className }: { songs: Song[]; className: string }) {
  const { playTrack, setPlaylist } = usePlayback();
  const first = songs[0];
  return (
    <button
      type="button"
      className={className}
      disabled={!first}
      onClick={() => {
        if (!first) return;
        setPlaylist(songs);
        playTrack(first);
      }}
    >
      ▶ Reproducir
    </button>
  );
}
