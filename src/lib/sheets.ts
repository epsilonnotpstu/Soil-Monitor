import 'server-only';
import type { ApiErrorCode } from './schemas';
import { readServerEnv, UPSTREAM_TIMEOUT_MS } from './server-env';

/**
 * Low-level client for the deployed Google Apps Script.
 *
 * The script is a fixed external API: it is already deployed, the firmware
 * depends on it, and it is not rewritten from this codebase.
 *
 * The important thing it does *not* do is return HTTP status codes. Every
 * response is 200, including failures — an auth rejection arrives as 200 with a
 * body of `{"error":"unauthorised"}`. So the body is inspected, never the
 * status, and the result is translated into a typed error that the route layer
 * can turn into a real status for our own clients.
 */

export class UpstreamError extends Error {
  readonly code: ApiErrorCode;
  readonly details: unknown;

  constructor(code: ApiErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'UpstreamError';
    this.code = code;
    this.details = details;
  }
}

export type AppsScriptAction =
  'list' | 'locations' | 'appendref' | 'health' | 'calibration';

export type QueryParams = Record<string, string | number | undefined>;

function buildUrl(
  baseUrl: string,
  token: string,
  action: AppsScriptAction,
  params: QueryParams,
): string {
  const url = new URL(baseUrl);
  url.searchParams.set('action', action);
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    url.searchParams.set(key, String(value));
  }
  // Set last so it is never overwritten by a caller-supplied param.
  url.searchParams.set('token', token);
  return url.toString();
}

/**
 * Detects the script's in-body error convention.
 *
 * Anything with a truthy `error` property is a failure regardless of the 200
 * status. `unauthorised` is mapped separately because a bad token is a
 * configuration problem the operator can fix, not a transient outage.
 */
function assertNotUpstreamError(body: unknown, url: string): void {
  if (typeof body !== 'object' || body === null) {
    throw new UpstreamError(
      'UPSTREAM_MALFORMED',
      'Apps Script returned a non-object body.',
      { received: typeof body },
    );
  }

  if (!('error' in body)) return;

  const raw = (body as { error: unknown }).error;
  if (!raw) return;

  const message = typeof raw === 'string' ? raw : JSON.stringify(raw);

  if (
    message.toLowerCase().includes('unauthoris') ||
    message.toLowerCase().includes('unauthoriz')
  ) {
    throw new UpstreamError(
      'UNAUTHORISED',
      'Apps Script rejected the token.',
      // The URL carries the token, so it is never included in the details.
      { action: new URL(url).searchParams.get('action') },
    );
  }

  throw new UpstreamError('UPSTREAM_UNAVAILABLE', message);
}

/**
 * Call the Apps Script and return its parsed body.
 *
 * Throws UpstreamError for every failure mode: unconfigured, timeout, transport
 * failure, non-JSON body, and the in-body error convention above.
 */
export async function callAppsScript<T = unknown>(
  action: AppsScriptAction,
  params: QueryParams = {},
): Promise<T> {
  const env = readServerEnv();
  if (!env) {
    throw new UpstreamError(
      'NOT_CONFIGURED',
      'APPS_SCRIPT_URL and APPS_SCRIPT_TOKEN are not set.',
    );
  }

  const url = buildUrl(env.appsScriptUrl, env.appsScriptToken, action, params);

  let response: Response;
  try {
    response = await fetch(url, {
      // Apps Script /exec answers a GET for every action, including the writes.
      method: 'GET',
      redirect: 'follow',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      cache: 'no-store',
    });
  } catch (cause) {
    const timedOut = cause instanceof Error && cause.name === 'TimeoutError';
    throw new UpstreamError(
      timedOut ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_UNAVAILABLE',
      timedOut
        ? `Apps Script did not respond within ${UPSTREAM_TIMEOUT_MS} ms.`
        : 'Could not reach the Apps Script endpoint.',
      { action },
    );
  }

  // A non-200 here means the deployment itself is wrong (revoked, deleted, or
  // requiring sign-in), not an application error, since the script always
  // answers 200 when it runs at all.
  if (!response.ok) {
    throw new UpstreamError(
      'UPSTREAM_UNAVAILABLE',
      `Apps Script deployment returned HTTP ${response.status}.`,
      { status: response.status, action },
    );
  }

  const text = await response.text();

  // The script's `route()` catches every thrown exception and its default
  // branch answers with plain text `ERROR: <message>`, not JSON — verified
  // against the deployment. Parsing that as malformed JSON would bury the real
  // message, so it is surfaced as-is.
  const plainError = /^\s*ERROR:\s*(.+)$/s.exec(text);
  if (plainError) {
    const message = plainError[1]?.trim() ?? 'unknown error';

    // The deployment predates this branch. That is a specific, fixable state —
    // paste the updated Code.gs and deploy a new version — and it deserves its
    // own code rather than being reported as "Google is unreachable".
    if (/unknown (action|calibration sub-action)/i.test(message)) {
      throw new UpstreamError(
        'UPSTREAM_ACTION_MISSING',
        `The deployed Apps Script does not support this action yet (${message}). Paste the updated apps-script/Code.gs and deploy a new version.`,
        { action },
      );
    }

    throw new UpstreamError(
      'UPSTREAM_UNAVAILABLE',
      `Apps Script reported: ${message}`,
      { action },
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    // Google serves an HTML sign-in page when the deployment's access is not
    // "Anyone with the link", which is the most common misconfiguration.
    const looksLikeLogin =
      text.includes('<html') || text.includes('accounts.google.com');
    throw new UpstreamError(
      'UPSTREAM_MALFORMED',
      looksLikeLogin
        ? 'Apps Script returned an HTML page instead of JSON — check that the deployment is accessible to anyone with the link.'
        : 'Apps Script returned a body that is not valid JSON.',
      { action, preview: text.slice(0, 200) },
    );
  }

  assertNotUpstreamError(body, url);

  return body as T;
}
