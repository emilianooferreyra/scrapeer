'use client';

import { useState } from 'react';
import type { Suggestion } from '@/lib/suggestions';
import { releaseUrl } from '@/lib/suggestions';
import styles from './paste-box.module.css';

function isMusicBrainz(value: string): boolean {
  const url = URL.parse(value.trim());
  return url !== null && url.hostname.replace(/^www\./, '') === 'musicbrainz.org';
}

/** The paste field; /resolve resolves the link and shows the CLI's error line if it fails. */
export function PasteBox({ examples }: { examples: Suggestion[] }) {
  const [value, setValue] = useState('');

  return (
    <>
      <form action="/resolve" method="get" className={styles.form} autoComplete="off">
        <input
          id="paste-url"
          name="url"
          type="text"
          required
          className={styles.input}
          placeholder="https://musicbrainz.org/release/…"
          aria-label="MusicBrainz album or recording link"
          value={value}
          onChange={(e) => setValue(e.currentTarget.value)}
        />
        <button className={styles.submit} type="submit">
          Resolver
        </button>
      </form>
      <div className={styles.hint} aria-live="polite">
        {isMusicBrainz(value) ? (
          <>
            <span className={styles.chip}>MusicBrainz</span>
            <span>link detectado</span>
          </>
        ) : value.trim() === '' && examples.length > 0 ? (
          <>
            <span>Probá con</span>
            {examples.map((album) => (
              <button
                key={album.id}
                type="button"
                className={styles.try}
                onClick={() => setValue(releaseUrl(album.id))}
              >
                {album.title}
              </button>
            ))}
          </>
        ) : null}
      </div>
    </>
  );
}
