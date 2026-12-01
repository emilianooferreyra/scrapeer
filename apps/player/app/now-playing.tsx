'use client';

import { useEffect, useRef } from 'react';
import { usePlayback, type TrackStatus } from './playback-context';
import styles from './dock.module.css';

function statusText(status: TrackStatus): string | null {
  switch (status.kind) {
    case 'searching':
      return 'Looking for it on YouTube…';
    case 'not_found':
      return 'Not found on YouTube.';
    case 'error':
      return status.message;
    case 'ready':
      return status.match.exact ? null : 'Closest YouTube match; the length differs.';
    case 'idle':
      return null;
  }
}

/** The YouTube player (visible, as YouTube requires) and where the track came from. */
export function NowPlaying() {
  const { currentTrack, audioRef, trackStatus } = usePlayback();
  const playerRef = useRef<HTMLDivElement>(null);
  const hasTrack = currentTrack !== null;

  useEffect(() => {
    const media = audioRef.current;
    const container = playerRef.current;
    if (!hasTrack || !media || !container) return;
    void media.attach(container);
    return () => {
      media.detach();
      container.replaceChildren();
    };
  }, [hasTrack, audioRef]);

  if (!currentTrack) {
    return null;
  }

  const status = statusText(trackStatus);

  // A floating card above the dock: the YouTube player must stay visible while it plays.
  return (
    <aside className={styles.card} aria-label="Now playing">
      <div className={styles.eyebrow}>Sonando · YouTube</div>
      <div ref={playerRef} className={styles.player} />
      {status ? <p className={styles.status}>{status}</p> : null}
      <div className={styles.links}>
        <a href={currentTrack.sourceUrl} target="_blank" rel="noreferrer">
          {currentTrack.source}
        </a>
        {trackStatus.kind === 'ready' ? (
          <a href={trackStatus.match.url} target="_blank" rel="noreferrer">
            YouTube
          </a>
        ) : null}
      </div>
    </aside>
  );
}
