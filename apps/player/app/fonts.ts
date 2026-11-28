import { Barlow_Condensed, Inter, JetBrains_Mono } from 'next/font/google';

/** Display: album titles and the brand, always uppercase and condensed. */
export const display = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-display',
});
/** Body text. */
export const body = Inter({ subsets: ['latin'], variable: '--font-body' });
/** Data: ISRCs, eyebrows, error lines. */
export const mono = JetBrains_Mono({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-mono' });
