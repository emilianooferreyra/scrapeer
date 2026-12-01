/**
 * What Ajustes shows. Server-only: it reads the environment, and returns whether the
 * YouTube key is set, never its value (keys never reach the browser, AGENTS.md).
 */
export const YOUTUBE_KEY_VARIABLE = 'SCRAPEER_YOUTUBE_API_KEY';

export type Settings = {
  youtube: { configured: boolean; variable: typeof YOUTUBE_KEY_VARIABLE };
  /** The only address the player listens on (package.json: -H 127.0.0.1). */
  host: '127.0.0.1';
};

export function readSettings(): Settings {
  const key = process.env[YOUTUBE_KEY_VARIABLE] ?? '';
  return {
    youtube: { configured: key.trim() !== '', variable: YOUTUBE_KEY_VARIABLE },
    host: '127.0.0.1',
  };
}
