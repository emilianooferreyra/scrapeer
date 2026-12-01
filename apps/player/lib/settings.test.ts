import { afterEach, describe, expect, it } from 'vitest';
import { isLoopbackHost, readSettings, readYouTubeKey } from './settings';

const KEY = 'SCRAPEER_YOUTUBE_API_KEY';
const original = process.env[KEY];
afterEach(() => {
  if (original === undefined) delete process.env[KEY];
  else process.env[KEY] = original;
});

describe('readYouTubeKey', () => {
  it('trims the value, so Ajustes and the YouTube route agree', () => {
    process.env[KEY] = '  AIza-secret-value-123 \n';
    expect(readYouTubeKey()).toBe('AIza-secret-value-123');
  });

  it('is empty when the variable is unset', () => {
    delete process.env[KEY];
    expect(readYouTubeKey()).toBe('');
  });
});

describe('readSettings', () => {
  it('says the YouTube key is set, and never carries its value', () => {
    process.env[KEY] = 'AIza-secret-value-123';
    const settings = readSettings('127.0.0.1:3000');
    expect(settings.youtube).toEqual({ configured: true, variable: KEY });
    expect(JSON.stringify(settings)).not.toContain('AIza-secret-value-123');
  });

  it('lists every source with whether its key is set, never the key', () => {
    process.env[KEY] = 'AIza-secret-value-123';
    const { sources } = readSettings('127.0.0.1:3000');
    expect(sources.map(({ label, keyEnv, configured }) => [label, keyEnv, configured])).toEqual([
      ['MusicBrainz', null, true],
      ['YouTube', KEY, true],
    ]);
    delete process.env[KEY];
    expect(readSettings('127.0.0.1:3000').sources[1]?.configured).toBe(false);
  });

  it('says it is missing when the variable is unset or blank', () => {
    delete process.env[KEY];
    expect(readSettings('127.0.0.1:3000').youtube.configured).toBe(false);
    process.env[KEY] = '   ';
    expect(readSettings('127.0.0.1:3000').youtube.configured).toBe(false);
  });

  it('reports the address the page was opened from, and whether it is loopback', () => {
    expect(readSettings('127.0.0.1:3000').access).toEqual({ host: '127.0.0.1:3000', loopback: true });
    expect(readSettings('192.168.1.20:3000').access).toEqual({ host: '192.168.1.20:3000', loopback: false });
    expect(readSettings(null).access).toEqual({ host: null, loopback: false });
  });
});

describe('isLoopbackHost', () => {
  it.each([
    ['127.0.0.1:3000', true],
    ['127.0.0.1', true],
    ['localhost:3000', true],
    ['[::1]:3000', true],
    ['192.168.1.20:3000', false],
    ['mac-de-emi.local:3000', false],
    ['127.0.0.1.evil.com', false],
    ['', false],
  ])('%s: %s', (host, expected) => {
    expect(isLoopbackHost(host)).toBe(expected);
  });
});
