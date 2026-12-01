import { afterEach, describe, expect, it } from 'vitest';
import { readSettings } from './settings';

const KEY = 'SCRAPEER_YOUTUBE_API_KEY';
const original = process.env[KEY];
afterEach(() => {
  if (original === undefined) delete process.env[KEY];
  else process.env[KEY] = original;
});

describe('readSettings', () => {
  it('says the YouTube key is set, and never carries its value', () => {
    process.env[KEY] = 'AIza-secret-value-123';
    const settings = readSettings();
    expect(settings.youtube).toEqual({ configured: true, variable: KEY });
    expect(JSON.stringify(settings)).not.toContain('AIza-secret-value-123');
  });

  it('says it is missing when the variable is unset or blank', () => {
    delete process.env[KEY];
    expect(readSettings().youtube.configured).toBe(false);
    process.env[KEY] = '   ';
    expect(readSettings().youtube.configured).toBe(false);
  });

  it('reports the loopback host the server listens on', () => {
    expect(readSettings().host).toBe('127.0.0.1');
  });
});
