import process from "node:process";
import type { ScrapeError } from "./core/errors";
import { silentLogger, type Logger } from "./core/logger";
import type { Provider } from "./core/provider";
import { err, ok, type Result } from "./core/result";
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
  /**
   * The links people paste (not the API calls), as patterns over `host + path + query`: a quick
   * hint before resolving. The SOURCES test keeps them in step with each provider's `match`.
   */
  readonly linkPatterns: readonly RegExp[];
  /** Retry once after a rate limit. Off where every lookup spends daily quota (YouTube). */
  readonly retryOnRateLimit: boolean;
  /** Completes "For now only ... work." in the unsupported-link message. */
  readonly accepts: string;
  readonly limits: Readonly<Record<string, HostLimit>>;
};

/** Providers `resolve` can route a link to, in match order. */
const PROVIDERS: readonly Registered[] = [
  {
    provider: musicbrainz,
    label: "MusicBrainz",
    linkPatterns: [
      /^(www\.)?musicbrainz\.org\/(release|recording)\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\/?$/i,
    ],
    retryOnRateLimit: true,
    accepts: "MusicBrainz release or recording links",
    // MusicBrainz allows 1 request per second (docs/05-providers.md).
    limits: { "musicbrainz.org": { capacity: 1, refillPerSec: 1, jitterMs: 250 } },
  },
  {
    provider: youtube,
    label: "YouTube",
    linkPatterns: [
      /^((www|m|music)\.)?youtube\.com\/watch\?(.*&)?v=[\w-]{11}(&.*)?$/,
      /^((www|m|music)\.)?youtube\.com\/(shorts|embed|live)\/[\w-]{11}\/?(\?.*)?$/,
      /^youtu\.be\/[\w-]{11}\/?(\?.*)?$/,
      /^((www|m|music)\.)?youtube\.com\/playlist\/?\?(.*&)?list=[\w-]{10,64}(&.*)?$/,
    ],
    retryOnRateLimit: false,
    accepts: "YouTube video or playlist links",
    // Quota, not rate, is YouTube's limit; this only keeps bursts polite.
    limits: { "www.googleapis.com": { capacity: 5, refillPerSec: 5, jitterMs: 100 } },
  },
];

/** One line per source for surfaces that list them (the player's Ajustes). */
export type SourceInfo = {
  readonly id: string;
  readonly label: string;
  readonly accepts: string;
  /** RegExp sources of the links the source resolves, matched against `host + path + query`. */
  readonly linkPatterns: readonly string[];
  /** The env variable with the user's key, or null when the source needs none. */
  readonly keyEnv: string | null;
};

export const SOURCES: readonly SourceInfo[] = PROVIDERS.map(
  ({ provider, label, accepts, linkPatterns }) => ({
    id: provider.id,
    label,
    accepts,
    linkPatterns: linkPatterns.map(({ source }) => source),
    keyEnv: provider.credentialEnv ?? null,
  }),
);

/** The display name of a provider id; the id itself for one the service does not know. */
export function sourceLabel(id: string): string {
  return PROVIDERS.find(({ provider }) => provider.id === id)?.label ?? id;
}

export type ExportCheck = {
  /** True when the export went through only because `allowUnreviewed` was set. */
  readonly unreviewed: boolean;
};

/**
 * The terms gate (ADR-020, docs/05-providers.md): only a source whose review allows it exports.
 * A source still waiting for its review can export locally with `allowUnreviewed`; a reviewed
 * source that does not allow export never can.
 */
export function checkExport(
  resource: Resource,
  { allowUnreviewed = false }: { readonly allowUnreviewed?: boolean } = {},
): Result<ExportCheck, ScrapeError> {
  const id = resource.kind === "track" ? resource.track.provider : resource.collection.provider;
  const registered = PROVIDERS.find(({ provider }) => provider.id === id);
  if (registered === undefined) {
    return err({ kind: "unsupported", message: `scrapeer has no source named ${id}.` });
  }
  const { policy } = registered.provider;
  if (policy.export) return ok({ unreviewed: false });
  if (policy.reviewedAt === null && allowUnreviewed) return ok({ unreviewed: true });
  const message =
    policy.reviewedAt === null
      ? `${registered.label} data cannot be exported until its terms review is recorded (ADR-020); for local development, the CLI's --allow-unreviewed skips this.`
      : `${registered.label} terms do not allow exporting its data.`;
  return err({ kind: "unsupported", message, provider: id });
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
      const registered = PROVIDERS.find(({ provider: candidate }) => candidate.match(url));
      if (registered === undefined) return err({ kind: "unsupported", message: UNSUPPORTED });
      const { provider } = registered;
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
      if (first.ok || first.error.kind !== "rate_limited" || !registered.retryOnRateLimit) {
        return first;
      }
      const waitSec = Math.min(first.error.retryAfterSec ?? 1, MAX_RETRY_WAIT_SEC);
      await sleep(waitSec * 1000, signal);
      if (signal?.aborted) {
        return err({ kind: "network_error", message: "The lookup was cancelled." });
      }
      return provider.resolve(url, ctx);
    },
  };
}
