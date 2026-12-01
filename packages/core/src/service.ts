import process from "node:process";
import type { ScrapeError } from "./core/errors";
import { silentLogger, type Logger } from "./core/logger";
import type { Provider } from "./core/provider";
import { err, type Result } from "./core/result";
import type { Resource } from "./core/schema";
import { createHttpTransport, type HttpTransport } from "./core/transport/http";
import type { HostLimit } from "./core/transport/rate-limiter";
import { musicbrainz } from "./providers/musicbrainz/provider";
import { youtube } from "./providers/youtube/provider";

/** What adapters need besides `resolve`: they import only from the service (AGENTS.md). */
export { resourceToCsv } from "./formats/csv";
export {
  attachmentHeader,
  EXPORT_FORMATS,
  exportResource,
  isExportFormat,
  partialNotice,
  type ExportFile,
  type ExportFormat,
} from "./formats/export";
export type { Resource } from "./core/schema";
export { describeError, type ScrapeError } from "./core/errors";

/** Identifies scrapeer and a contact on every request (ADR-017); never a browser string. */
export const USER_AGENT = "scrapeer/0.0.0 ( https://github.com/emilianooferreyra/scrapeer )";

/** What the service knows about each provider beyond its contract: its links and its pace. */
type Registered = {
  readonly provider: Provider;
  /** How surfaces name the source ("MusicBrainz", "YouTube"), so none hardcodes one. */
  readonly label: string;
  /** Hosts of the links people paste (not the API hosts), for a quick hint before resolving. */
  readonly linkHosts: readonly string[];
  /** Completes "For now only ... work." in the unsupported-link message. */
  readonly accepts: string;
  readonly limits: Readonly<Record<string, HostLimit>>;
};

/** Providers `resolve` can route a link to, in match order. */
const PROVIDERS: readonly Registered[] = [
  {
    provider: musicbrainz,
    label: "MusicBrainz",
    linkHosts: ["musicbrainz.org", "www.musicbrainz.org"],
    accepts: "MusicBrainz release or recording links",
    // MusicBrainz allows 1 request per second (docs/05-providers.md).
    limits: { "musicbrainz.org": { capacity: 1, refillPerSec: 1, jitterMs: 250 } },
  },
  {
    provider: youtube,
    label: "YouTube",
    linkHosts: ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"],
    accepts: "YouTube video links",
    // Quota, not rate, is YouTube's limit; this only keeps bursts polite.
    limits: { "www.googleapis.com": { capacity: 5, refillPerSec: 5, jitterMs: 100 } },
  },
];

/** One line per source for surfaces that list them (the player's Ajustes). */
export type SourceInfo = {
  readonly id: string;
  readonly label: string;
  readonly accepts: string;
  readonly linkHosts: readonly string[];
  /** The env variable with the user's key, or null when the source needs none. */
  readonly keyEnv: string | null;
};

export const SOURCES: readonly SourceInfo[] = PROVIDERS.map(
  ({ provider, label, accepts, linkHosts }) => ({
    id: provider.id,
    label,
    accepts,
    linkHosts,
    keyEnv: provider.credentialEnv ?? null,
  }),
);

/** The display name of a provider id; the id itself for one the service does not know. */
export function sourceLabel(id: string): string {
  return PROVIDERS.find(({ provider }) => provider.id === id)?.label ?? id;
}

/** Longest wait honored before the single retry of a rate-limited lookup. */
const MAX_RETRY_WAIT_SEC = 5;

export type ScrapeerOptions = {
  readonly logger?: Logger;
  /** Replaces the HTTP transport; tests use it to answer without the network. */
  readonly transport?: HttpTransport;
  /** Replaces the wait before a retry; tests use it to skip real time. Ends early on abort. */
  readonly sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** Where provider keys are read from; defaults to process.env. Tests pass their own. */
  readonly env?: Readonly<Record<string, string | undefined>>;
};

export type ResolveOptions = { readonly signal?: AbortSignal };

/**
 * The service layer every surface shares (docs/07-superficies.md): the CLI and the player
 * call it, so a link resolves, fails and reads the same everywhere.
 */
export type Scrapeer = {
  resolve(input: string, options?: ResolveOptions): Promise<Result<Resource, ScrapeError>>;
};

function defaultTransport(logger: Logger): HttpTransport {
  return createHttpTransport({
    hosts: PROVIDERS.flatMap(({ provider }) => provider.hosts),
    officialApi: PROVIDERS.flatMap(({ provider }) => provider.officialApi),
    userAgent: USER_AGENT,
    robotsToken: "scrapeer",
    limits: Object.fromEntries(PROVIDERS.flatMap(({ limits }) => Object.entries(limits))),
    logger,
  });
}

/** Resolves after `ms`, or as soon as `signal` aborts. */
function realSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise<void>((done) => {
    if (signal?.aborted) {
      done();
      return;
    }
    const timer = setTimeout(finish, ms);
    signal?.addEventListener("abort", finish, { once: true });
    function finish() {
      clearTimeout(timer);
      signal?.removeEventListener("abort", finish);
      done();
    }
  });
}

const UNSUPPORTED = `For now only ${PROVIDERS.map(({ accepts }) => accepts).join(" and ")} work.`;

export function createScrapeer(options: ScrapeerOptions = {}): Scrapeer {
  const logger = options.logger ?? silentLogger;
  const transport = options.transport ?? defaultTransport(logger);
  const sleep = options.sleep ?? realSleep;
  const env = options.env ?? process.env;

  return {
    async resolve(input, { signal } = {}) {
      const url = URL.parse(input.trim());
      if (url === null) return err({ kind: "invalid_input", message: "That is not a link." });
      const provider = PROVIDERS.find(({ provider: candidate }) => candidate.match(url))?.provider;
      if (provider === undefined) return err({ kind: "unsupported", message: UNSUPPORTED });
      // Keys come only from env (AGENTS.md), and each provider gets only its own.
      const apiKey =
        provider.credentialEnv === undefined ? "" : (env[provider.credentialEnv] ?? "").trim();
      const ctx = {
        transport,
        logger,
        ...(signal === undefined ? {} : { signal }),
        ...(apiKey === "" ? {} : { apiKey }),
      };
      const first = await provider.resolve(url, ctx);
      // MusicBrainz often answers 503 to the first lookup right after robots.txt; one retry,
      // after the wait it asks for (capped), is enough. General backoff is Phase 4.
      if (first.ok || first.error.kind !== "rate_limited") return first;
      const waitSec = Math.min(first.error.retryAfterSec ?? 1, MAX_RETRY_WAIT_SEC);
      await sleep(waitSec * 1000, signal);
      if (signal?.aborted) {
        return err({ kind: "network_error", message: "The lookup was cancelled." });
      }
      return provider.resolve(url, ctx);
    },
  };
}
