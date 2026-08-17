import 'server-only';

/**
 * Server-only configuration.
 *
 * The Apps Script URL and token are secrets. They are read here and nowhere
 * else, they are never exposed through a NEXT_PUBLIC_* variable, and no module
 * that reaches the client may import this file — the `server-only` import above
 * turns an accidental client import into a build error rather than a leak that
 * ships in the bundle.
 */

export type ServerEnv = {
  appsScriptUrl: string;
  appsScriptToken: string;
};

/**
 * Returns null when the upstream is not configured, so routes can answer with a
 * precise NOT_CONFIGURED instead of failing as though Google were down. The app
 * is expected to run before credentials exist.
 */
export function readServerEnv(): ServerEnv | null {
  const appsScriptUrl = process.env.APPS_SCRIPT_URL?.trim();
  const appsScriptToken = process.env.APPS_SCRIPT_TOKEN?.trim();

  if (!appsScriptUrl || !appsScriptToken) return null;

  return { appsScriptUrl, appsScriptToken };
}

/**
 * Upstream call budget. Beyond this the route answers 503 rather than hanging.
 *
 * Raised from 10 s after real timeouts on the dashboard: Apps Script regularly
 * takes 10-20 s to return a few thousand rows, and the analysis and pairs routes
 * ask for up to 20,000. A timeout here surfaces as "something went wrong" on a
 * request that would have succeeded, which is the least useful failure the app
 * can produce.
 */
export const UPSTREAM_TIMEOUT_MS = 30_000;

/**
 * Cache windows. The node writes every 30 s, so polling harder than this only
 * burns Google Apps Script quota without producing a newer number.
 */
export const CACHE_SECONDS = {
  list: 20,
  latest: 10,
  locations: 60,
  health: 10,
} as const;
