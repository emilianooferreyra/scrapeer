/** Parses a link without the static URL.parse, which older browsers lack. */
function parse(value: string): URL | null {
  try {
    return new URL(value.trim());
  } catch {
    return null;
  }
}

/** True for a musicbrainz.org link; the paste box shows the provider chip for it. */
export function isMusicBrainzLink(value: string): boolean {
  const url = parse(value);
  return url !== null && url.hostname.replace(/^www\./, '') === 'musicbrainz.org';
}
