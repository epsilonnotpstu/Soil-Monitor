import 'server-only';
import { NextResponse } from 'next/server';
import type { ZodError } from 'zod';
import { UpstreamError } from './sheets';
import type { ApiErrorCode } from './schemas';

/**
 * Shared response construction for every API route.
 *
 * Two jobs: turn the Apps Script's always-200 world into honest HTTP statuses
 * for our own clients, and apply an explicit CORS allowlist.
 */

const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  BAD_REQUEST: 400,
  UNAUTHORISED: 401,
  // The upstream is reachable but wrong, which is a gateway problem, not ours.
  UPSTREAM_MALFORMED: 502,
  // The script is running an older deployment that lacks this branch.
  UPSTREAM_ACTION_MISSING: 501,
  UPSTREAM_TIMEOUT: 503,
  UPSTREAM_UNAVAILABLE: 503,
  NOT_CONFIGURED: 503,
  INTERNAL: 500,
};

/**
 * Origins permitted to call these routes.
 *
 * The Android build runs from `capacitor://localhost` (and `https://localhost`
 * on some WebView configurations), so both are named explicitly. The allowlist
 * is never `*`: these routes accept POST, and a wildcard on a write endpoint
 * would let any page on the internet append rows to the study's data.
 */
function allowedOrigins(): string[] {
  const origins = [
    'capacitor://localhost',
    'https://localhost',
    'http://localhost:3000',
    'http://localhost:3001',
  ];

  const vercelUrl =
    process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  if (vercelUrl) origins.push(`https://${vercelUrl}`);

  const extra = process.env.ALLOWED_ORIGINS;
  if (extra) {
    origins.push(
      ...extra
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean),
    );
  }

  return origins;
}

export function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get('origin');
  if (!origin || !allowedOrigins().includes(origin)) return {};

  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

export function preflight(request: Request): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(request),
  });
}

export function ok<T>(
  request: Request,
  body: T,
  cacheSeconds: number,
): NextResponse {
  return NextResponse.json(body, {
    headers: {
      ...corsHeaders(request),
      // The node writes every 30 s; a shorter window would only burn Apps
      // Script quota without producing a newer number.
      'Cache-Control': `public, max-age=0, s-maxage=${cacheSeconds}, stale-while-revalidate=${cacheSeconds * 2}`,
    },
  });
}

export function fail(
  request: Request,
  code: ApiErrorCode,
  message: string,
  details?: unknown,
): NextResponse {
  return NextResponse.json(
    { error: { code, message, ...(details === undefined ? {} : { details }) } },
    {
      status: STATUS_BY_CODE[code],
      headers: { ...corsHeaders(request), 'Cache-Control': 'no-store' },
    },
  );
}

export function failValidation(
  request: Request,
  error: ZodError,
): NextResponse {
  return fail(
    request,
    'BAD_REQUEST',
    'One or more parameters were invalid.',
    error.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    })),
  );
}

/**
 * Translate anything thrown inside a route into a typed response. An unexpected
 * error becomes a generic INTERNAL rather than leaking a stack trace or a URL
 * that carries the token.
 */
export function failFromUnknown(
  request: Request,
  error: unknown,
): NextResponse {
  if (error instanceof UpstreamError) {
    return fail(request, error.code, error.message, error.details);
  }
  return fail(request, 'INTERNAL', 'Unexpected server error.');
}
