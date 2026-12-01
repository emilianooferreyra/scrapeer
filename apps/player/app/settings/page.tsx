import { headers } from 'next/headers';
import { Suspense } from 'react';
import { readSettings, YOUTUBE_KEY_VARIABLE } from '@/lib/settings';
import screen from '@/app/screen.module.css';
import styles from './settings.module.css';

async function Cards() {
  // Rendered per request: the Host header says where this page was opened from, and the
  // key is read from the server's environment at runtime (it changes only on restart).
  const { youtube, access, sources } = readSettings((await headers()).get('host'));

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
        {sources.map((source) => (
          <div key={source.label} className={styles.row}>
            <span>
              {source.label} · {source.accepts}
            </span>
            <span className={`${styles.badge} ${source.configured ? styles.ok : styles.missing}`}>
              <i />
              {source.keyEnv === null ? 'Sin clave' : source.configured ? 'Con clave' : 'Falta la clave'}
            </span>
          </div>
        ))}
        <p>MusicBrainz admite una consulta por segundo; YouTube limita por cuota diaria. ListenBrainz llega en esta fase.</p>
      </section>

      <section className={styles.card} aria-labelledby="srv-title">
        <div className={styles.row}>
          <h2 id="srv-title">Servidor</h2>
          <span className={`${styles.badge} ${access.loopback ? styles.ok : styles.missing}`}>
            <i />
            {access.loopback ? 'Local' : 'Expuesto'}
          </span>
        </div>
        {access.loopback ? (
          <p>
            Abriste el player desde <code>{access.host}</code>, tu propia máquina. <code>pnpm dev</code> y{' '}
            <code>pnpm start</code> escuchan solo en <code>127.0.0.1</code>, así nadie en tu red puede abrirlo ni gastar
            tu cuota.
          </p>
        ) : (
          <p role="alert">
            Abriste el player desde <code>{access.host ?? 'una dirección desconocida'}</code>, que no es tu máquina: el
            servidor está escuchando fuera de <code>127.0.0.1</code> y otros en tu red pueden usarlo. Frenalo y arrancalo
            con <code>pnpm dev</code> desde la raíz del repo.
          </p>
        )}
        <p>La biblioteca vive en memoria y se borra al reiniciar.</p>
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
