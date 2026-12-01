import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ViewTransition } from 'react';
import { getPlaylistWithSongs } from '@/lib/library';
import { KIND_LABEL } from '@/lib/types';
import { formatDuration } from '@/lib/utils';
import { Ambient } from '@/app/ambient';
import { TrackTable } from './track-table';
import { PlayAll } from './play-all';
import styles from './album.module.css';

export default async function PlaylistPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string }>;
}) {
  const id = (await params).id;
  // Back goes to the screen the album was opened from.
  const fromLibrary = (await searchParams).from === 'library';
  const playlist = await getPlaylistWithSongs(id);

  if (!playlist) {
    notFound();
  }

  const exportHref = (format: 'csv' | 'json') =>
    `/p/${encodeURIComponent(playlist.id)}/export?format=${format}`;
  const minutes = Math.round(playlist.duration / 60);
  const tracks = `${playlist.trackCount} ${playlist.trackCount === 1 ? 'track' : 'tracks'}`;

  return (
    <>
      <Ambient covers={playlist.coverUrl ? [playlist.coverUrl] : []} />
      <div className={styles.wrap}>
        <Link href={fromLibrary ? '/library' : '/'} className={styles.back}>
          ‹ {fromLibrary ? 'Biblioteca' : 'Inicio'}
        </Link>
        <header className={styles.head}>
          <ViewTransition name={`cover-${playlist.id}`} share="morph">
            {playlist.coverUrl ? (
              <img className={styles.cover} src={playlist.coverUrl} alt={`Cover of ${playlist.name}`} />
            ) : (
              <div className={styles.cover} />
            )}
          </ViewTransition>
          <div>
            <div className={styles.eyebrow}>{KIND_LABEL[playlist.kind]} · {playlist.source}</div>
            <h1 className={styles.title}>{playlist.name}</h1>
            <div className={styles.meta}>
              {playlist.artist ? <span>{playlist.artist}</span> : null}
              <span>{tracks}</span>
              {minutes > 0 ? <span>{minutes} min</span> : null}
              <span>
                <a href={playlist.sourceUrl} target="_blank" rel="noreferrer">
                  {playlist.source}
                </a>
              </span>
            </div>
            {playlist.notice ? (
              <p role="status" className={styles.notice}>
                Export: {playlist.notice}
              </p>
            ) : null}
            <div className={styles.acts}>
              <PlayAll songs={playlist.songs} className={`${styles.btn} ${styles.primary}`} />
              {playlist.exportable ? (
                <>
                  <a className={styles.btn} href={exportHref('csv')} download>
                    CSV
                  </a>
                  <a className={styles.btn} href={exportHref('json')} download>
                    JSON
                  </a>
                </>
              ) : null}
            </div>
          </div>
        </header>

        <div className={styles.tableBox}>
          <TrackTable songs={playlist.songs} albumArtist={playlist.artist} />
        </div>

        <div className={styles.sumbar}>
          <div className={styles.sum}>
            <b>{tracks}</b> · {formatDuration(playlist.duration)} en total
          </div>
          {playlist.exportable ? (
            <>
              <a className={`${styles.btn} ${styles.mini}`} href={exportHref('csv')} download>
                CSV
              </a>
              <a className={`${styles.btn} ${styles.mini}`} href={exportHref('json')} download>
                JSON
              </a>
            </>
          ) : (
            <span className={styles.sum}>Export pendiente: falta la revisión de términos de {playlist.source}</span>
          )}
        </div>
      </div>
    </>
  );
}
