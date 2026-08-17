import {
  fail,
  failFromUnknown,
  failValidation,
  ok,
  preflight,
} from '@/lib/api-response';
import { getProvider } from '@/lib/providers';
import { calibrationInputSchema } from '@/lib/schemas';
import { CACHE_SECONDS } from '@/lib/server-env';

/**
 * Saved calibration fits.
 *
 * Append-only by design. A stored fit records what was believed at a point in
 * time, so editing one in place would destroy the history the student needs in
 * order to say which constants produced which dataset.
 *
 * Until the updated apps-script/Code.gs is deployed these calls return 501 with
 * UPSTREAM_ACTION_MISSING, which the UI renders as "deploy the script", not as
 * a generic outage.
 */
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const runs = await getProvider().listCalibrationRuns();
    return ok(request, { count: runs.length, rows: runs }, CACHE_SECONDS.list);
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

  const parsed = calibrationInputSchema.safeParse(body);
  if (!parsed.success) {
    return failValidation(request, parsed.error);
  }

  try {
    await getProvider().appendCalibrationRun(parsed.data);
    return ok(request, { ok: true }, 0);
  } catch (error) {
    return failFromUnknown(request, error);
  }
}

export function OPTIONS(request: Request) {
  return preflight(request);
}
