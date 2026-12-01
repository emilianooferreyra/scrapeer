/** A source as the paste box needs it: its name and the hosts of its links. */
export type LinkSource = { readonly label: string; readonly linkHosts: readonly string[] };

/** Parses a link without the static URL.parse, which older browsers lack. */
function parse(value: string): URL | null {
  try {
    return new URL(value.trim());
  } catch {
    return null;
  }
}

/** Which source a pasted link belongs to, by host; null when none. Only a hint: /resolve decides. */
export function detectSource(value: string, sources: readonly LinkSource[]): string | null {
  const url = parse(value);
  if (url === null || (url.protocol !== 'https:' && url.protocol !== 'http:')) return null;
  const host = url.hostname.toLowerCase();
  return sources.find((source) => source.linkHosts.includes(host))?.label ?? null;
}
