'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './top-nav.module.css';

/** The three screens; the server only listens on 127.0.0.1. */
export function TopNav() {
  const pathname = usePathname();
  const home = pathname === '/' || pathname.startsWith('/p/');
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
          <Link href="/library" className={tab(pathname === '/library')} aria-current={pathname === '/library' ? 'page' : undefined}>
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
