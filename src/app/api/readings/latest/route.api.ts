import { failFromUnknown, ok, preflight } from '@/lib/api-response';
import { getProvider } from '@/lib/providers';
import { hasTimestamp } from '@/lib/schemas';
import { CACHE_SECONDS } from '@/lib/server-env';

/**
 * Newest record per location.
 *
 * The upstream has no "latest" action, so this scans a recent window and reduces
 * it. A location that has not reported inside that window simply does not appear
 * — deliberately, rather than being padded with a stale or invented row. Use
 * /api/locations for last-seen times of quiet points.
 */
export const dynamic = 'force-dynamic';

/**
 * Window size. At one write per 30 s this covers roughly four hours of a single
 * active node, which is comfortably enough to catch the newest row for every
 * location that is currently running.
 */
const SCAN_ROWS = 500;

export async function GET(request: Request) {
  try {
    const rows = await getProvider().listEspReadings({ limit: SCAN_ROWS });

    const newestByLocation = new Map<string, (typeof rows)[number]>();

    for (const row of rows) {
      if (!hasTimestamp(row) || row.location === null) continue;

      const current = newestByLocation.get(row.location);
      if (
        !current ||
        !current.timestamp ||
        Date.parse(row.timestamp) > Date.parse(current.timestamp)
      ) {
        newestByLocation.set(row.location, row);
      }
    }

    return ok(
      request,
      { rows: [...newestByLocation.values()], scannedRows: rows.length },
      CACHE_SECONDS.latest,
    );
  } catch (error) {
    return failFromUnknown(request, error);
  }
}

export function OPTIONS(request: Request) {
  return preflight(request);
}
