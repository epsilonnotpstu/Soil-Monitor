import { failFromUnknown, ok, preflight } from '@/lib/api-response';
import { getProvider } from '@/lib/providers';
import { CACHE_SECONDS } from '@/lib/server-env';

/**
 * Upstream reachability and last-write age.
 *
 * This is the route the header status indicator polls, so it must answer
 * quickly and never hang: `callAppsScript` aborts at 10 s and the failure comes
 * back as a typed code the indicator can render precisely — "not configured"
 * looks nothing like "Google is down", and the student needs to tell them apart.
 */
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const health = await getProvider().health();

    const lastWriteMs = health.lastWrite
      ? Date.parse(health.lastWrite)
      : Number.NaN;
    const ageSeconds = Number.isNaN(lastWriteMs)
      ? null
      : Math.max(0, Math.round((Date.now() - lastWriteMs) / 1000));

    return ok(
      request,
      {
        ok: health.ok,
        espRows: health.espRows,
        refRows: health.refRows,
        lastWrite: health.lastWrite,
        serverTime: health.serverTime,
        /** Seconds since the node last wrote, or null if it never has. */
        lastWriteAgeSeconds: ageSeconds,
        checkedAt: new Date().toISOString(),
      },
      CACHE_SECONDS.health,
    );
  } catch (error) {
    return failFromUnknown(request, error);
  }
}

export function OPTIONS(request: Request) {
  return preflight(request);
}
