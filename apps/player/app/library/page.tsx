import Link from 'next/link';
import { Suspense, ViewTransition } from 'react';
import { getPlaylists, searchSongs } from '@/lib/library';
import { KIND_LABEL } from '@/lib/types';
import { Ambient } from '@/app/ambient';
import { TrackTable } from '@/app/p/[id]/track-table';
import screen from '@/app/screen.module.css';
import styles from './library.module.css';

type Props = { searchParams: Promise<{ q?: string }> };

async function Results({ searchParams }: Props) {
  const query = (await searchParams).q?.trim() ?? '';
  if (query === '') return null;
  const songs = await searchSongs(query);
  return (
    <section className={screen.section}>
      <div className={screen.head}>
        <h2>Tracks que coinciden con “{query}”</h2>
        <span>
          {songs.length} {songs.length === 1 ? 'track' : 'tracks'} ·{' '}
          <Link href="/library" className={styles.clear}>
            Limpiar
          </Link>
        </span>
      </div>
      {songs.length > 0 ? (
        <div className={styles.tableBox}>
          <TrackTable songs={songs} showAlbum />
        </div>
      ) : (
        <p className={screen.empty}>Ningún track de la biblioteca coincide. Probá con otro título, artista o álbum.</p>
      )}
    </section>
  );
}

async function SearchBox({ searchParams }: Props) {
  const query = (await searchParams).q ?? '';
  return (
    <form action="/library" method="get" className={styles.search} role="search">
      <input
        id="library-search"
        name="q"
        type="search"
        defaultValue={query}
        placeholder="Buscar por título, artista o álbum"
        aria-label="Buscar en la biblioteca"
      />
      <button type="submit">Buscar</button>
    </form>
  );
}

async function Albums() {
  const playlists = await getPlaylists();
  if (playlists.length === 0) {
    return (
      <p className={screen.empty}>
        Todavía no resolviste nada en esta sesión. <Link href="/">Pegá un link en Inicio</Link> y aparece acá.
      </p>
    );
  }
  return (
    <>
      <Ambient covers={playlists.flatMap((p) => (p.coverUrl ? [p.coverUrl] : []))} />
      <div className={styles.grid}>
        {playlists.map((playlist) => (
          <Link key={playlist.id} href={`/p/${playlist.id}?from=library`} className={styles.item}>
            <div className={styles.art}>
              <ViewTransition name={`cover-${playlist.id}`} share="morph">
                {playlist.coverUrl ? <img src={playlist.coverUrl} alt="" /> : <div />}
              </ViewTransition>
              <span className={styles.kind}>{KIND_LABEL[playlist.kind]}</span>
            </div>
            <div className={styles.name}>{playlist.name}</div>
            <div className={styles.artist}>{playlist.artist}</div>
          </Link>
        ))}
      </div>
    </>
  );
}

export default function LibraryPage(props: Props) {
  return (
    <div className={screen.wrap}>
      <section className={screen.hero}>
        <div className={screen.eyebrow}>Esta sesión · en memoria</div>
        <h1 className={screen.title}>Biblioteca</h1>
        <p className={screen.lead}>
          Todo lo que resolviste desde que arrancó el servidor. Se borra al reiniciarlo: todavía no se guarda en disco.
        </p>
        <Suspense fallback={<div className={styles.search} />}>
          <SearchBox {...props} />
        </Suspense>
      </section>
      <Suspense fallback={null}>
        <Results {...props} />
      </Suspense>
      <section className={screen.section}>
        <div className={screen.head}>
          <h2>Álbumes y tracks</h2>
        </div>
        <Suspense fallback={null}>
          <Albums />
        </Suspense>
      </section>
    </div>
  );
}
