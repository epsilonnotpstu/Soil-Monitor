import { failFromUnknown, ok, preflight } from '@/lib/api-response';
import { getProvider } from '@/lib/providers';
import { CACHE_SECONDS } from '@/lib/server-env';

/** Every point tag the node has ever written, with counts and last-seen times. */
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const locations = await getProvider().listLocations();
    return ok(request, { locations }, CACHE_SECONDS.locations);
  } catch (error) {
    return failFromUnknown(request, error);
  }
}

export function OPTIONS(request: Request) {
  return preflight(request);
}
