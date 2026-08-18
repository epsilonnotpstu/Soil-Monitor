import { isBelowCalibratedSpan, SALINITY_PEN } from './instruments';
import type { ReferenceReading } from './schemas';
import {
  blandAltman,
  comparisonSummary,
  type BlandAltman,
  type ComparisonSummary,
  type PairedSample,
} from './stats';
import { ecToPpt, type TdsScale } from './units';

/**
 * Agreement between the two liquid instruments.
 *
 * The pen-type salinity meter's readings have been recorded and exported since
 * the first reference row and analysed nowhere. That is a gap worth closing on
 * its own, but it matters more here than usual: `docs/ASSUMPTIONS.md` §3 states
 * that the pen is two-point calibrated at 7 and 40 ppt and that a 1:5 extract
 * at 0–0.5 ppt is extrapolation. That is currently an assertion. Comparing the
 * pen against the PCD-431 turns it into a measurement — which is the whole
 * method of this project applied to its own instruments.
 *
 * Direction is deliberate and matches `comparisonSummary`'s convention: the
 * PCD-431 is the `reference` (the predictor, the instrument ASSUMPTIONS.md says
 * to trust) and the pen is the `node` (the response). Reversing them would fit
 * a line in the opposite direction to the one plotted.
 */

export type PenSample = {
  /** Reference sheet row. */
  id: string;
  ecUsCm: number;
  /** Salinity implied by the PCD-431's EC at the stated scale, in ppt. */
  derivedPpt: number;
  /** What the pen actually read, in ppt. */
  penPpt: number;
  /** Below the pen's P1 = 7 ppt calibration point, i.e. extrapolating. */
  belowCalibratedSpan: boolean;
};

export type PenAgreement = {
  /** The TDS scale the derived ppt figures were computed at. */
  scale: TdsScale;
  /** Every row with both instruments filled in. */
  samples: PenSample[];
  /** Rows left out because the pen was extrapolating below its span. */
  excludedBelowSpan: number;
  summary: ComparisonSummary | null;
  agreement: BlandAltman | null;
};

/**
 * Compare the pen against the PCD-431.
 *
 * Readings below the pen's calibrated span are excluded by default and counted,
 * never silently dropped and never blocked — the same treatment they already
 * get in the salinity regressions. Passing `includeBelowSpan` brings them back,
 * which is what the visible toggle in the UI is for.
 */
export function penAgreement(
  references: readonly ReferenceReading[],
  scale: TdsScale,
  options: { includeBelowSpan?: boolean } = {},
): PenAgreement {
  const includeBelowSpan = options.includeBelowSpan ?? false;
  const samples: PenSample[] = [];

  for (const reference of references) {
    const ec = reference.pcd_431_ec_us_cm;
    const pen = reference.salinity_meter_ppt;

    if (typeof ec !== 'number' || typeof pen !== 'number') continue;
    if (!Number.isFinite(ec) || !Number.isFinite(pen)) continue;

    samples.push({
      id: reference.id,
      ecUsCm: ec,
      derivedPpt: ecToPpt(ec, scale),
      penPpt: pen,
      belowCalibratedSpan: isBelowCalibratedSpan(SALINITY_PEN, pen, 'ppt'),
    });
  }

  const usable = includeBelowSpan
    ? samples
    : samples.filter((s) => !s.belowCalibratedSpan);

  const excludedBelowSpan = samples.length - usable.length;

  if (usable.length === 0) {
    return {
      scale,
      samples,
      excludedBelowSpan,
      summary: null,
      agreement: null,
    };
  }

  const pairs: PairedSample[] = usable.map((s) => ({
    reference: s.derivedPpt,
    node: s.penPpt,
    id: s.id,
  }));

  return {
    scale,
    samples,
    excludedBelowSpan,
    summary: comparisonSummary(pairs),
    agreement: blandAltman(pairs),
  };
}

// ---------------------------------------------------------------------------
// Meter temperature cross-check
// ---------------------------------------------------------------------------

/**
 * How far the two meters' sample temperatures may differ before the row is
 * worth a second look, in °C.
 *
 * JUDGEMENT, not an instrument figure — neither meter publishes a temperature
 * accuracy, so no derivation is available. Both probes sit in the same beaker
 * at the same time, so a difference beyond a couple of degrees means they were
 * not in the same sample state: the beaker sat and equilibrated between the two
 * readings, one value was written into the wrong column, or a digit was
 * transposed. Any of those needs a person, which is why this flags rather than
 * corrects.
 */
export const METER_TEMP_TOLERANCE_C = 2;

export type TemperatureDisagreement = {
  id: string;
  pcdTempC: number;
  penTempC: number;
  differenceC: number;
};

/**
 * Rows where the two meters disagree about the sample's temperature.
 *
 * Note what this deliberately does **not** do: it never applies a temperature
 * correction to EC. The PCD-431 has automatic temperature compensation, so a
 * second correction on top would double-correct and produce exactly the kind of
 * confident wrong number this project is built to avoid. These two columns are
 * useful as a consistency check and nothing more.
 */
export function temperatureDisagreements(
  references: readonly ReferenceReading[],
  toleranceC: number = METER_TEMP_TOLERANCE_C,
): TemperatureDisagreement[] {
  const flagged: TemperatureDisagreement[] = [];

  for (const reference of references) {
    const pcd = reference.pcd_431_temp_c;
    const pen = reference.salinity_meter_temp_c;

    if (typeof pcd !== 'number' || typeof pen !== 'number') continue;
    if (!Number.isFinite(pcd) || !Number.isFinite(pen)) continue;

    const difference = pen - pcd;
    if (Math.abs(difference) <= toleranceC) continue;

    flagged.push({
      id: reference.id,
      pcdTempC: pcd,
      penTempC: pen,
      differenceC: difference,
    });
  }

  return flagged;
}
