import Link from 'next/link';
import { SOURCES } from '@scrapeer/core';
import { ViewTransition } from 'react';
import { getPlaylists } from '@/lib/library';
import { SHELVES, coverOf, releaseUrl, type Suggestion } from '@/lib/suggestions';
import type { Playlist } from '@/lib/types';
import { Ambient } from './ambient';
import { PasteBox } from './paste-box';
import styles from './home.module.css';

const exportHref = (id: string, format: 'csv' | 'json') =>
  `/p/${encodeURIComponent(id)}/export?format=${format}`;

/** The cover keeps its identity across pages, so it morphs into the album header. */
function Cover({ id, src, className }: { id: string; src: string | null; className?: string }) {
  return (
    <ViewTransition name={`cover-${id}`} share="morph">
      {src ? <img src={src} alt="" className={className} /> : <div className={className} />}
    </ViewTransition>
  );
}

function RecentCard({ playlist, eyebrow }: { playlist: Playlist; eyebrow: string }) {
  return (
    <article className={styles.card}>
      {playlist.coverUrl ? <img className={styles.cardBg} src={playlist.coverUrl} alt="" /> : null}
      <div className={styles.cardInner}>
        <div>
          <div className={styles.eyebrow}>{eyebrow}</div>
          <h3>
            <Link href={`/p/${playlist.id}`} className={styles.cardLink}>
              {playlist.name}
            </Link>
          </h3>
          <p>{playlist.artist}</p>
          <div className={styles.acts}>
            <a className={styles.pill} href={exportHref(playlist.id, 'csv')} download>
              CSV
            </a>
            <a className={styles.pill} href={exportHref(playlist.id, 'json')} download>
              JSON
            </a>
          </div>
        </div>
        <Cover id={playlist.id} src={playlist.coverUrl} className={styles.cardCover} />
      </div>
    </article>
  );
}

function Tile({ href, id, cover, title, artist }: { href: string; id: string; cover: string | null; title: string; artist: string }) {
  return (
    <Link href={href} className={styles.tile}>
      <div className={styles.art}>
        <Cover id={id} src={cover} />
        <span className={styles.play} aria-hidden="true">
          ▶
        </span>
      </div>
      <div className={styles.tileTitle}>{title}</div>
      <div className={styles.tileArtist}>{artist}</div>
    </Link>
  );
}

const suggestionTile = (album: Suggestion) => (
  <Tile
    key={album.id}
    href={`/resolve?url=${encodeURIComponent(releaseUrl(album.id))}`}
    id={album.id}
    cover={coverOf(album.id)}
    title={album.title}
    artist={album.artist}
  />
);

export default async function Home() {
  const playlists = await getPlaylists();
  // An album already in the library leaves the suggestions, whichever edition was resolved.
  const key = (title: string, artist: string) => `${title} | ${artist}`.toLowerCase();
  const resolvedIds = new Set(playlists.map((playlist) => playlist.id));
  const resolvedNames = new Set(playlists.map((playlist) => key(playlist.name, playlist.artist)));
  const shelves = SHELVES.map((shelf) => ({
    ...shelf,
    albums: shelf.albums.filter(
      (album) => !resolvedIds.has(album.id) && !resolvedNames.has(key(album.title, album.artist)),
    ),
  })).filter((shelf) => shelf.albums.length > 0);
  const [first, second, ...rest] = playlists;
  const recent = [first, second].filter((playlist) => playlist !== undefined);
  const covers = [
    ...playlists.flatMap((playlist) => (playlist.coverUrl ? [playlist.coverUrl] : [])),
    ...shelves.flatMap((shelf) => shelf.albums.map((album) => coverOf(album.id))),
  ];

  return (
    <>
      <Ambient covers={covers} />
      <div className={styles.wrap}>
        <section className={styles.hero}>
          <div className={styles.eyebrow}>{SOURCES.map(({ label }) => label).join(' · ')} → CSV · JSON</div>
          <h1 className={styles.title}>
            Pegá un link,
            <br />
            sacá la <em>tabla</em>
          </h1>
          <PasteBox examples={shelves[0]?.albums.slice(0, 2) ?? []} sources={SOURCES.map(({ label, linkPatterns }) => ({ label, linkPatterns }))} />
        </section>

        {recent.length > 0 ? (
          <section className={styles.section}>
            <div className={styles.head}>
              <h2>Recién resueltos</h2>
              <span>esta sesión</span>
            </div>
            <div className={styles.big}>
              {recent.map((playlist, i) => (
                <RecentCard key={playlist.id} playlist={playlist} eyebrow={i === 0 ? 'El último' : 'Antes'} />
              ))}
            </div>
          </section>
        ) : null}

        {rest.length > 0 ? (
          <section className={styles.section}>
            <div className={styles.head}>
              <h2>Tu biblioteca</h2>
              <span>{playlists.length} resueltos</span>
            </div>
            <div className={styles.shelf}>
              {rest.map((playlist) => (
                <Tile
                  key={playlist.id}
                  href={`/p/${playlist.id}`}
                  id={playlist.id}
                  cover={playlist.coverUrl}
                  title={playlist.name}
                  artist={playlist.artist}
                />
              ))}
            </div>
          </section>
        ) : null}

        {shelves.map((shelf) => (
          <section key={shelf.title} className={styles.section}>
            <div className={styles.head}>
              <h2>{shelf.title}</h2>
              <span>{shelf.note}</span>
            </div>
            <div className={styles.shelf}>{shelf.albums.map(suggestionTile)}</div>
          </section>
        ))}
      </div>
    </>
  );
}
