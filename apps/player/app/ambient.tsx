'use client';

import { useEffect, useState } from 'react';
import styles from './ambient.module.css';

/**
 * The blurred cover-art backdrop (taken from Explo). With several covers it crossfades
 * between them every few seconds; with one it stays on that cover.
 */
export function Ambient({ covers }: { covers: string[] }) {
  const [index, setIndex] = useState(0);
  const count = covers.length;

  useEffect(() => {
    setIndex(0);
    if (count < 2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setIndex((current) => (current + 1) % count), 6000);
    return () => clearInterval(timer);
  }, [count, covers]);

  // Every cover stays mounted (and so loaded); only .on moves, which runs the fade.
  return (
    <div className={styles.ambient} aria-hidden="true">
      {covers.map((cover, i) => (
        <img
          key={cover}
          className={`${styles.layer} ${i === index % Math.max(count, 1) ? styles.on : ''}`}
          src={cover}
          alt=""
          loading={i === 0 ? 'eager' : 'lazy'}
        />
      ))}
    </div>
  );
}
