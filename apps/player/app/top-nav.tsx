'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './top-nav.module.css';

/** Inicio, plus the two screens still to come; the server only listens on 127.0.0.1. */
export function TopNav() {
  const pathname = usePathname();
  const home = pathname === '/' || pathname.startsWith('/p/');

  return (
    <header className={styles.nav}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand}>
          scrape<b>er</b>
        </Link>
        <nav className={styles.tabs} aria-label="Sections">
          <Link href="/" className={`${styles.tab} ${home ? styles.active : ''}`} aria-current={home ? 'page' : undefined}>
            Inicio
          </Link>
          <span className={`${styles.tab} ${styles.soon}`} title="Coming next" aria-disabled="true">
            Biblioteca
          </span>
          <span className={`${styles.tab} ${styles.soon}`} title="Coming next" aria-disabled="true">
            Ajustes
          </span>
        </nav>
        <div className={styles.local}>
          <i className={styles.dot} />
          <span className={styles.localText}>127.0.0.1 · local</span>
        </div>
      </div>
    </header>
  );
}
