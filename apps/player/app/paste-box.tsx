'use client';

import { useState } from 'react';
import type { Suggestion } from '@/lib/suggestions';
import { releaseUrl } from '@/lib/suggestions';
import { detectSource, type LinkSource } from '@/lib/links';
import styles from './paste-box.module.css';

/** The paste field; /resolve resolves the link and shows the CLI's error line if it fails. */
export function PasteBox({ examples, sources }: { examples: Suggestion[]; sources: readonly LinkSource[] }) {
  const [value, setValue] = useState('');
  const source = detectSource(value, sources);
  const names = sources.map(({ label }) => label).join(' o ');

  return (
    <>
      <form action="/resolve" method="get" className={styles.form} autoComplete="off">
        <input
          id="paste-url"
          name="url"
          type="text"
          required
          className={styles.input}
          placeholder={`Pegá un link de ${names}`}
          aria-label={`Link de ${names}`}
          value={value}
          onChange={(e) => setValue(e.currentTarget.value)}
        />
        <button className={styles.submit} type="submit">
          Resolver
        </button>
      </form>
      <div className={styles.hint} aria-live="polite">
        {source !== null ? (
          <>
            <span className={styles.chip}>{source}</span>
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
