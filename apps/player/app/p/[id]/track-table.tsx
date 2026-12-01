'use client';

import { usePlayback } from '@/app/playback-context';
import type { Song } from '@/lib/types';
import { formatDuration } from '@/lib/utils';
import { useEffect, useRef } from 'react';
import styles from './track-table.module.css';

function TrackRow({
  track,
  index,
  albumArtist,
  showAlbum,
}: {
  track: Song;
  index: number;
  albumArtist: string;
  showAlbum: boolean;
}) {
  const { currentTrack, playTrack, togglePlayPause, isPlaying, setActivePanel, handleKeyNavigation } =
    usePlayback();
  const isCurrentTrack = currentTrack?.id === track.id;

  function activate() {
    setActivePanel('tracklist');
    if (isCurrentTrack) {
      togglePlayPause();
    } else {
      playTrack(track);
    }
  }

  return (
    <tr
      className={`${styles.row} ${isCurrentTrack ? styles.current : ''}`}
      tabIndex={0}
      aria-current={isCurrentTrack ? 'true' : undefined}
      onClick={(e) => {
        e.preventDefault();
        activate();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          activate();
        } else {
          handleKeyNavigation(e, 'tracklist');
        }
      }}
    >
      <td className={styles.num}>
        {isCurrentTrack && isPlaying ? (
          <span className={styles.bars} aria-label="Playing">
            <i />
            <i />
            <i />
          </span>
        ) : (
          <>
            <span className={styles.index}>{index + 1}</span>
            <span className={styles.playIcon} aria-hidden="true">
              ▶
            </span>
          </>
        )}
      </td>
      <td>
        <div className={styles.name}>{track.name}</div>
        {showAlbum ? (
          <div className={styles.artist}>
            {[track.artist, track.album].filter(Boolean).join(' · ')}
          </div>
        ) : track.artist && track.artist !== albumArtist ? (
          <div className={styles.artist}>{track.artist}</div>
        ) : null}
      </td>
      <td className={styles.isrc}>{track.isrcs.length > 0 ? `${track.isrcs.length} ISRC` : '—'}</td>
      <td>
        <span className={styles.src} title="MusicBrainz">
          <i />
          MB
        </span>
      </td>
      <td className={`${styles.dur}`}>{track.duration ? formatDuration(track.duration) : '—'}</td>
    </tr>
  );
}

/** `showAlbum`: rows from several albums (search results) say which album each one is from. */
export function TrackTable({
  songs,
  albumArtist = '',
  showAlbum = false,
}: {
  songs: Song[];
  albumArtist?: string;
  showAlbum?: boolean;
}) {
  const tableRef = useRef<HTMLTableElement>(null);
  const { registerPanelRef, setActivePanel, setPlaylist } = usePlayback();

  useEffect(() => {
    registerPanelRef('tracklist', tableRef);
  }, [registerPanelRef]);

  useEffect(() => {
    setPlaylist(songs);
  }, [songs, setPlaylist]);

  return (
    <table ref={tableRef} className={styles.table} onClick={() => setActivePanel('tracklist')}>
      <thead>
        <tr>
          <th className={styles.num}>#</th>
          <th>Título</th>
          <th>ISRC</th>
          <th>Fuente</th>
          <th className={styles.dur}>Dur.</th>
        </tr>
      </thead>
      <tbody>
        {songs.map((track, index) => (
          <TrackRow key={track.id} track={track} index={index} albumArtist={albumArtist} showAlbum={showAlbum} />
        ))}
      </tbody>
    </table>
  );
}
