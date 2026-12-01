import { connection } from 'next/server';
import { Suspense } from 'react';
import { readSettings, YOUTUBE_KEY_VARIABLE } from '@/lib/settings';
import screen from '@/app/screen.module.css';
import styles from './settings.module.css';

async function Cards() {
  // Read on every request: the key can change in .env without a rebuild.
  await connection();
  const { youtube, host } = readSettings();

  return (
    <div className={styles.list}>
      <section className={styles.card} aria-labelledby="yt-title">
        <div className={styles.row}>
          <h2 id="yt-title">Clave de YouTube</h2>
          <span className={`${styles.badge} ${youtube.configured ? styles.ok : styles.missing}`}>
            <i />
            {youtube.configured ? 'Configurada' : 'Falta'}
          </span>
        </div>
        <div className={styles.field} aria-label="Valor de la clave">
          <span>{youtube.configured ? '••••••••••••••••' : 'sin valor'}</span>
          <span className={styles.lock}>🔒 viene de .env</span>
        </div>
        <p>
          El player la usa solo para buscar el video de cada tema al darle play. Se lee en el servidor y nunca llega al
          navegador, por eso no se puede ver ni editar desde acá.
        </p>
        {youtube.configured ? null : (
          <ol className={styles.steps}>
            <li>
              Creá una clave de la YouTube Data API v3 en Google Cloud.
            </li>
            <li>
              Agregá <code>{YOUTUBE_KEY_VARIABLE}=tu-clave</code> al <code>.env</code> de la raíz del repo.
            </li>
            <li>
              Reiniciá <code>pnpm dev</code>.
            </li>
          </ol>
        )}
        <p>Cada búsqueda gasta 101 de las 10.000 unidades diarias de la cuota; el resultado queda en memoria por tema.</p>
      </section>

      <section className={styles.card} aria-labelledby="src-title">
        <h2 id="src-title">Fuentes</h2>
        <div className={styles.row}>
          <span>MusicBrainz · álbumes y grabaciones</span>
          <span className={`${styles.badge} ${styles.ok}`}>
            <i />
            Sin clave
          </span>
        </div>
        <p>Una consulta por segundo, como pide MusicBrainz. ListenBrainz y las playlists de YouTube llegan en la Fase 3.</p>
      </section>

      <section className={styles.card} aria-labelledby="srv-title">
        <h2 id="srv-title">Servidor</h2>
        <div className={styles.row}>
          <span>
            Escucha solo en <code>{host}</code>
          </span>
          <span className={`${styles.badge} ${styles.ok}`}>
            <i />
            Local
          </span>
        </div>
        <p>Nadie más en tu red puede abrir el player ni gastar tu cuota. La biblioteca vive en memoria y se borra al reiniciar.</p>
      </section>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <div className={screen.wrap}>
      <section className={screen.hero}>
        <div className={screen.eyebrow}>Solo lectura</div>
        <h1 className={screen.title}>Ajustes</h1>
        <p className={screen.lead}>Cómo está configurado este player. Las claves se cargan por variables de entorno.</p>
      </section>
      <section className={screen.section}>
        <Suspense fallback={null}>
          <Cards />
        </Suspense>
      </section>
    </div>
  );
}
