/** A source as the paste box needs it: its name and the links it resolves. */
export type LinkSource = { readonly label: string; readonly linkPatterns: readonly string[] };

/** Parses a link without the static URL.parse, which older browsers lack. */
function parse(value: string): URL | null {
  try {
    return new URL(value.trim());
  } catch {
    return null;
  }
}

/**
 * Which source resolves a pasted link, by the service's link patterns; null when none.
 * Only a hint: /resolve decides.
 */
export function detectSource(value: string, sources: readonly LinkSource[]): string | null {
  const url = parse(value);
  if (url === null || (url.protocol !== 'https:' && url.protocol !== 'http:')) return null;
  const text = `${url.hostname.toLowerCase()}${url.pathname}${url.search}`;
  return (
    sources.find(({ linkPatterns }) => linkPatterns.some((pattern) => new RegExp(pattern).test(text)))
      ?.label ?? null
  );
}
