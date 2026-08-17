import type { z } from 'zod';
import { isNative } from './native';
import { apiErrorSchema, type ApiErrorCode } from './schemas';

/**
 * The single fetch indirection.
 *
 * No component calls `fetch` directly. Every request goes through here so that
 * one environment variable retargets the whole app: the web build leaves
 * NEXT_PUBLIC_API_BASE empty and talks to its own routes on the same origin,
 * while the Android build — a static export with no server of its own — points
 * at the deployed Vercel origin over HTTPS.
 *
 * That indirection is what makes one codebase serve both targets. Bypassing it
 * anywhere breaks the mobile build in a way that only shows up on a device.
 */

/**
 * Where requests go.
 *
 * Only the native build uses NEXT_PUBLIC_API_BASE. On the web the app must
 * always talk to its own origin: pointing a browser build at an absolute host
 * turns every call into a cross-origin request that the CORS allowlist has to
 * know about, and a LAN address baked in for an Android build then breaks the
 * web app entirely. Same-origin is both correct and unbreakable there.
 */
export const API_BASE = isNative()
  ? (process.env.NEXT_PUBLIC_API_BASE ?? '')
  : '';

export class ApiClientError extends Error {
  readonly code: ApiErrorCode | 'NETWORK' | 'MALFORMED';
  readonly status: number;
  readonly details: unknown;

  constructor(
    code: ApiErrorCode | 'NETWORK' | 'MALFORMED',
    message: string,
    status: number,
    details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export type QueryValue = string | number | boolean | undefined | null;

function buildUrl(path: string, params?: Record<string, QueryValue>): string {
  const url = `${API_BASE}${path}`;
  if (!params) return url;

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }

  const qs = search.toString();
  return qs ? `${url}?${qs}` : url;
}

async function toApiError(response: Response): Promise<ApiClientError> {
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return new ApiClientError(
      'MALFORMED',
      'The server returned a response that could not be read.',
      response.status,
    );
  }

  const parsed = apiErrorSchema.safeParse(body);
  if (parsed.success) {
    return new ApiClientError(
      parsed.data.error.code,
      parsed.data.error.message,
      response.status,
      parsed.data.error.details,
    );
  }

  return new ApiClientError(
    'MALFORMED',
    'The server returned an unrecognised error.',
    response.status,
    body,
  );
}

async function request<S extends z.ZodTypeAny>(
  input: RequestInfo,
  init: RequestInit,
  schema: S,
): Promise<z.infer<S>> {
  let response: Response;
  try {
    response = await fetch(input, init);
  } catch {
    // Offline, DNS failure, or the device left the hotspot mid-request. The
    // mobile shell turns this into the cached-data banner rather than an error
    // page, so it needs to be distinguishable from a server-side failure.
    throw new ApiClientError('NETWORK', 'Could not reach the server.', 0);
  }

  if (!response.ok) {
    throw await toApiError(response);
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ApiClientError(
      'MALFORMED',
      'The server returned a body that is not valid JSON.',
      response.status,
    );
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new ApiClientError(
      'MALFORMED',
      'The server returned data in an unexpected shape.',
      response.status,
      parsed.error.issues,
    );
  }

  return parsed.data;
}

export function apiGet<S extends z.ZodTypeAny>(
  path: string,
  schema: S,
  params?: Record<string, QueryValue>,
  signal?: AbortSignal,
): Promise<z.infer<S>> {
  return request(
    buildUrl(path, params),
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
      ...(signal ? { signal } : {}),
    },
    schema,
  );
}

export function apiPost<S extends z.ZodTypeAny>(
  path: string,
  body: unknown,
  schema: S,
  signal?: AbortSignal,
): Promise<z.infer<S>> {
  return request(
    buildUrl(path),
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
      ...(signal ? { signal } : {}),
    },
    schema,
  );
}
