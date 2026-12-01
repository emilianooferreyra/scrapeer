'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import styles from './top-nav.module.css';

/** The three screens; the server only listens on 127.0.0.1. */
export function TopNav() {
  const pathname = usePathname();
  // An album page belongs to the screen it was opened from: Biblioteca adds ?from=library.
  const fromLibrary = useSearchParams().get('from') === 'library';
  const album = pathname.startsWith('/p/');
  const home = pathname === '/' || (album && !fromLibrary);
  const library = pathname === '/library' || (album && fromLibrary);
  const tab = (active: boolean) => `${styles.tab} ${active ? styles.active : ''}`;

  return (
    <header className={styles.nav}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand}>
          scrape<b>er</b>
        </Link>
        <nav className={styles.tabs} aria-label="Sections">
          <Link href="/" className={tab(home)} aria-current={home ? 'page' : undefined}>
            Inicio
          </Link>
          <Link href="/library" className={tab(library)} aria-current={library ? 'page' : undefined}>
            Biblioteca
          </Link>
          <Link href="/settings" className={tab(pathname === '/settings')} aria-current={pathname === '/settings' ? 'page' : undefined}>
            Ajustes
          </Link>
        </nav>
        <div className={styles.local}>
          <i className={styles.dot} />
          <span className={styles.localText}>127.0.0.1 · local</span>
        </div>
      </div>
    </header>
  );
}
