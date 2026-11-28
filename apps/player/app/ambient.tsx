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

  // Two layers: the current cover and the previous one fading out under it.
  const current = covers[index % Math.max(count, 1)];
  const previous = count > 1 ? covers[(index - 1 + count) % count] : undefined;

  return (
    <div className={styles.ambient} aria-hidden="true">
      {previous ? <img key={previous + ':prev'} className={styles.layer} src={previous} alt="" /> : null}
      {current ? (
        <img key={current} className={`${styles.layer} ${styles.on}`} src={current} alt="" />
      ) : null}
    </div>
  );
}
