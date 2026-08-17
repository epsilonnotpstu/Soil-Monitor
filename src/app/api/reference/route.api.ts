import {
  fail,
  failFromUnknown,
  failValidation,
  ok,
  preflight,
} from '@/lib/api-response';
import { getProvider } from '@/lib/providers';
import { readingsQuerySchema, referenceInputSchema } from '@/lib/schemas';
import { CACHE_SECONDS } from '@/lib/server-env';

/**
 * Manual reference-meter readings.
 *
 * POST is the only write path in the app that a person drives, so the payload is
 * validated hard: out-of-range values are rejected rather than written and
 * discovered later during analysis. A salinity reading below the meter's
 * calibrated span is NOT rejected — it is real data taken outside the
 * instrument's adjusted range, and the UI flags it rather than refusing it.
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
    const rows = await getProvider().listReferenceReadings(parsed.data);
    return ok(request, { count: rows.length, rows }, CACHE_SECONDS.list);
  } catch (error) {
    return failFromUnknown(request, error);
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(request, 'BAD_REQUEST', 'Request body was not valid JSON.');
  }

  const parsed = referenceInputSchema.safeParse(body);
  if (!parsed.success) {
    return failValidation(request, parsed.error);
  }

  try {
    await getProvider().appendReferenceReading(parsed.data);
    return ok(request, { ok: true }, 0);
  } catch (error) {
    return failFromUnknown(request, error);
  }
}

export function OPTIONS(request: Request) {
  return preflight(request);
}
