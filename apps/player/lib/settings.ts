/**
 * What Ajustes shows. Server-only: it reads the environment and the request, and says
 * whether the YouTube key is set, never its value (keys never reach the browser, AGENTS.md).
 */
import { SOURCES } from '@scrapeer/core';

export const YOUTUBE_KEY_VARIABLE = 'SCRAPEER_YOUTUBE_API_KEY';

/** The user's YouTube key, trimmed; '' when unset. Every reader goes through here. */
export function readYouTubeKey(): string {
  return (process.env[YOUTUBE_KEY_VARIABLE] ?? '').trim();
}

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

/** True when a Host header names this machine; anything else means the player is reachable from outside. */
export function isLoopbackHost(host: string): boolean {
  const name = host.startsWith('[') ? host.slice(0, host.indexOf(']') + 1) : host.split(':')[0];
  return name !== undefined && LOOPBACK.has(name.toLowerCase());
}

export type Settings = {
  youtube: { configured: boolean; variable: typeof YOUTUBE_KEY_VARIABLE };
  /** Every source the service knows, and whether the key it needs is set (never the key). */
  sources: { label: string; accepts: string; keyEnv: string | null; configured: boolean }[];
  /**
   * Where this page was opened from. The server's bind address is not visible to the app,
   * but a page opened from a LAN address proves the server is not loopback-only.
   */
  access: { host: string | null; loopback: boolean };
};

export function readSettings(requestHost: string | null): Settings {
  return {
    youtube: { configured: readYouTubeKey() !== '', variable: YOUTUBE_KEY_VARIABLE },
    sources: SOURCES.map(({ label, accepts, keyEnv }) => ({
      label,
      accepts,
      keyEnv,
      configured: keyEnv === null || (process.env[keyEnv] ?? '').trim() !== '',
    })),
    access: { host: requestHost, loopback: requestHost !== null && isLoopbackHost(requestHost) },
  };
}
