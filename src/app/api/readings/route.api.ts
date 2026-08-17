import {
  failFromUnknown,
  failValidation,
  ok,
  preflight,
} from '@/lib/api-response';
import { getProvider } from '@/lib/providers';
import { readingsQuerySchema } from '@/lib/schemas';
import { CACHE_SECONDS } from '@/lib/server-env';

/**
 * Node readings for a time range and location.
 *
 * Note that the upstream applies its row limit *before* filtering by date, so a
 * range reaching far back can return fewer rows than exist once the sheet grows
 * past the limit. The count returned here is what was actually retrieved, never
 * an assertion about how many readings exist.
 */
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = readingsQuerySchema.safeParse(
    Object.fromEntries(url.searchParams),
  );

  if (!parsed.success) {
    return failValidation(request, parsed.error);
  }

  try {
    const rows = await getProvider().listEspReadings(parsed.data);
    return ok(request, { count: rows.length, rows }, CACHE_SECONDS.list);
  } catch (error) {
    return failFromUnknown(request, error);
  }
}

export function OPTIONS(request: Request) {
  return preflight(request);
}
