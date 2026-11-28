import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import { NowPlaying } from './now-playing';
import { PlaybackProvider } from './playback-context';
import { PlaybackControls } from './playback-controls';
import { TopNav } from './top-nav';
import { body, display, mono } from './fonts';

export const metadata: Metadata = {
  title: 'scrapeer',
  description: 'Paste a music link, get one clean table with provenance.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#0e0c10',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body className="dark min-h-[100dvh]">
        <PlaybackProvider>
          {/* usePathname is request data: under Cache Components it needs its own boundary. */}
          <Suspense fallback={<div className="h-[61px]" />}>
            <TopNav />
          </Suspense>
          <main className="relative z-[1] pb-32">
            <Suspense fallback={null}>{children}</Suspense>
          </main>
          <NowPlaying />
          <PlaybackControls />
        </PlaybackProvider>
      </body>
    </html>
  );
}
