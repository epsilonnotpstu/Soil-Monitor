import { median } from './analysis';
import type { ReferenceReading } from './schemas';
import { TDS_SCALES, type TdsScale } from './units';

/**
 * Recovering the PCD-431's TDS scale factor from the data it already produced.
 *
 * `docs/ASSUMPTIONS.md` §2 records this as an open question: a conductivity
 * meter does not measure TDS, it measures EC and multiplies by a factor that
 * depends on which salt mixture it assumes — 0.5 on the NaCl scale, 0.7 on the
 * "442" scale. The two differ by 40%, and using the wrong one puts a 40% error
 * into every TDS figure in the thesis.
 *
 * The app cannot know which the meter is set to. **The data can.** Every
 * reference row carries `pcd_431_ec_us_cm` and `pcd_431_tds_ppm` from the same
 * meter on the same sample, so k = TDS / EC comes straight out of the division.
 * That is a measurement, not an assumption, which is why it belongs in the app
 * rather than in a note asking someone to check the manual.
 *
 * What the ratio is immune to and what it is not: the meter's absolute accuracy
 * cancels entirely, because both numbers are the same measurement scaled by a
 * constant. Display quantisation does not cancel, which is what the minimum-EC
 * gate below is for.
 */

/**
 * Lowest EC reading whose ratio is trusted, in µS/cm.
 *
 * The PCD-431 displays 1 µS/cm and 1 ppm steps on its low range, so a reading
 * of E µS/cm carries a quantisation uncertainty in k of roughly k/E. At 20
 * µS/cm that is about ±0.025 — an order of magnitude smaller than the 0.20 gap
 * between the two candidate scales, so the two remain cleanly separable.
 * Below it they blur, and a blurred answer to this question is worse than none.
 */
export const MIN_EC_FOR_SCALE = 20;

/**
 * Rows required before a scale is declared.
 *
 * One row is arithmetically sufficient — it is a ratio of two exact displayed
 * numbers. Three is required anyway, because a single transposed digit would
 * otherwise settle a question the whole TDS analysis rests on. Reading EC and
 * TDS from this meter is one switch position apart, so three costs nothing.
 */
export const MIN_ROWS_FOR_SCALE = 3;

/**
 * Largest spread across rows that still counts as agreement.
 *
 * The named scales sit 0.20 apart. A spread beyond a quarter of that means the
 * rows cannot agree on which scale the meter was using — a changed setting
 * mid-session, a typo, or an EC and a TDS written down from different samples.
 * Any of those needs a human, so the result says so instead of averaging the
 * disagreement away.
 */
export const SCALE_AGREEMENT_SPREAD = 0.05;

/** How close k must sit to a published scale to be called that scale. */
export const SCALE_MATCH_TOLERANCE = 0.05;

export type ScaleSample = {
  /** Reference sheet row this ratio came from. */
  id: string;
  ecUsCm: number;
  tdsPpm: number;
  k: number;
};

export type RecoveredScale =
  | {
      status: 'insufficient';
      /** Usable rows found, which is fewer than `MIN_ROWS_FOR_SCALE`. */
      n: number;
      samples: ScaleSample[];
    }
  | {
      status: 'inconsistent';
      k: number;
      spread: number;
      n: number;
      samples: ScaleSample[];
    }
  | {
      status: 'recovered';
      /** Median of the per-row ratios. */
      k: number;
      spread: number;
      n: number;
      /** The published scale k matches, or null when it matches neither. */
      nearest: TdsScale | null;
      samples: ScaleSample[];
    };

function usableSamples(
  references: readonly ReferenceReading[],
): ScaleSample[] {
  const samples: ScaleSample[] = [];

  for (const reference of references) {
    const ec = reference.pcd_431_ec_us_cm;
    const tds = reference.pcd_431_tds_ppm;

    if (typeof ec !== 'number' || typeof tds !== 'number') continue;
    if (!Number.isFinite(ec) || !Number.isFinite(tds)) continue;
    // Below the gate the ratio is quantisation noise; at or below zero it is
    // not a ratio at all.
    if (ec < MIN_EC_FOR_SCALE) continue;
    if (tds < 0) continue;

    samples.push({ id: reference.id, ecUsCm: ec, tdsPpm: tds, k: tds / ec });
  }

  return samples;
}

/**
 * Which published scale a measured k corresponds to, or null when it sits near
 * neither. Returning null is a real outcome, not a failure: a meter may be
 * configured with a factor this project has not catalogued, and reporting the
 * measured number with no label is more useful than forcing it into one.
 */
export function nearestScale(k: number): TdsScale | null {
  let best: TdsScale | null = null;
  let bestDistance = Infinity;

  for (const [name, factor] of Object.entries(TDS_SCALES) as [
    TdsScale,
    number,
  ][]) {
    const distance = Math.abs(k - factor);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = name;
    }
  }

  return bestDistance <= SCALE_MATCH_TOLERANCE ? best : null;
}

/**
 * Measure the meter's TDS scale factor from paired EC and TDS readings.
 *
 * The point estimate is the median rather than the mean, matching the rest of
 * this codebase: at three or four rows a single mistyped digit moves a mean
 * enough to cross between the two scales, and the median does not move at all.
 */
export function recoverTdsScale(
  references: readonly ReferenceReading[],
): RecoveredScale {
  const samples = usableSamples(references);

  if (samples.length < MIN_ROWS_FOR_SCALE) {
    return { status: 'insufficient', n: samples.length, samples };
  }

  const ratios = samples.map((s) => s.k);
  const k = median(ratios);
  if (k === null) {
    return { status: 'insufficient', n: samples.length, samples };
  }

  const spread = Math.max(...ratios) - Math.min(...ratios);

  if (spread > SCALE_AGREEMENT_SPREAD) {
    return { status: 'inconsistent', k, spread, n: samples.length, samples };
  }

  return {
    status: 'recovered',
    k,
    spread,
    n: samples.length,
    nearest: nearestScale(k),
    samples,
  };
}
