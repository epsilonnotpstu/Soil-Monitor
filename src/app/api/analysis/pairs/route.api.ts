import {
  failFromUnknown,
  failValidation,
  ok,
  preflight,
} from '@/lib/api-response';
import { pairReadings } from '@/lib/pairing';
import { getProvider } from '@/lib/providers';
import { pairsQuerySchema } from '@/lib/schemas';
import { CACHE_SECONDS } from '@/lib/server-env';

/**
 * Node↔reference pairs, computed server-side.
 *
 * Pairing runs here rather than in the browser because it needs the full node
 * history around each reference reading, which can be tens of thousands of rows
 * — far more than the comparison view would otherwise download.
 *
 * The response carries the separation for every pair and the reason for every
 * reference that could not be matched. Nothing is silently dropped: a reference
 * reading missing from the comparison must be explainable.
 */
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = pairsQuerySchema.safeParse(
    Object.fromEntries(url.searchParams),
  );

  if (!parsed.success) {
    return failValidation(request, parsed.error);
  }

  const query = parsed.data;

  try {
    const provider = getProvider();

    const [references, nodeReadings] = await Promise.all([
      provider.listReferenceReadings({
        limit: 20000,
        ...(query.from ? { from: query.from } : {}),
        ...(query.to ? { to: query.to } : {}),
        ...(query.location ? { location: query.location } : {}),
      }),
      provider.listEspReadings({
        limit: 20000,
        ...(query.from ? { from: query.from } : {}),
        ...(query.to ? { to: query.to } : {}),
        ...(query.location ? { location: query.location } : {}),
      }),
    ]);

    const { pairs, unpaired } = pairReadings(references, nodeReadings);

    return ok(
      request,
      {
        pairs,
        unpaired,
        referenceCount: references.length,
        nodeCount: nodeReadings.length,
      },
      CACHE_SECONDS.list,
    );
  } catch (error) {
    return failFromUnknown(request, error);
  }
}

export function OPTIONS(request: Request) {
  return preflight(request);
}
