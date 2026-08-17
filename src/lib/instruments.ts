/**
 * Reference instrument registry.
 *
 * Each handheld meter is described as data — its ranges, resolution, accuracy
 * formula and calibrated span — so that the comparison charts can draw the right
 * uncertainty band and raise the right warning without any per-instrument code.
 * Adding a fourth meter later is a new entry in this file.
 *
 * Where a manufacturer figure is not in hand, the field is `null` and the UI
 * says so. It is never filled with a plausible guess: an invented uncertainty
 * band is worse than a missing one, because it looks authoritative.
 */

export type UncertaintyBasis = {
  /** Half-width of the accuracy band, in the same unit as the reading. */
  plusMinus: number;
  unit: string;
  /** Human-readable derivation, shown in tooltips and in the export notes. */
  derivation: string;
};

export type InstrumentRange = {
  id: string;
  /** Inclusive lower and upper bound of the range, in `unit`. */
  min: number;
  max: number;
  unit: string;
  /** Smallest displayed increment — one "digit" (d) in the accuracy formula. */
  resolution: number;
  /** Fraction of full scale contributing to the accuracy band, e.g. 0.05. */
  fullScaleFraction: number;
  /** Number of digits contributing to the accuracy band. */
  digits: number;
};

function uncertaintyForRange(range: InstrumentRange): UncertaintyBasis {
  const fromScale = range.fullScaleFraction * range.max;
  const fromDigits = range.digits * range.resolution;
  const plusMinus = fromScale + fromDigits;
  const pct = range.fullScaleFraction * 100;
  return {
    plusMinus,
    unit: range.unit,
    derivation: `±(${pct}% F.S. + ${range.digits} d) = ±(${pct / 100} × ${range.max} + ${range.digits} × ${range.resolution}) = ±${plusMinus} ${range.unit}`,
  };
}

export type Instrument = {
  id: string;
  /** Model designation. Never translated. */
  model: string;
  maker: string;
  ranges: InstrumentRange[];
  /**
   * The span the instrument is actually calibrated across, when that differs
   * from its measuring range. Readings outside it are extrapolation.
   */
  calibratedSpan: {
    min: number;
    max: number;
    unit: string;
    note: string;
  } | null;
};

/**
 * Lutron PMS-714 — two-pin resistive soil moisture probe.
 *
 * Full scale is 50%, so ±(5% F.S. + 5 d) works out to a flat ±3.0 percentage
 * points across the whole range: 0.05 × 50 = 2.5, plus 5 × 0.1 = 0.5.
 *
 * This is the number that bounds the entire moisture comparison. The node can
 * never be shown as more accurate than ±3.0 pp, because the thing it is being
 * measured against is not.
 */
const PMS_714_MOISTURE_RANGE: InstrumentRange = {
  id: 'moisture',
  min: 0,
  max: 50,
  unit: '%',
  resolution: 0.1,
  fullScaleFraction: 0.05,
  digits: 5,
};

export const PMS_714: Instrument = {
  id: 'pms714',
  model: 'PMS-714',
  maker: 'Lutron',
  ranges: [PMS_714_MOISTURE_RANGE],
  calibratedSpan: null,
};

/**
 * Lutron PCD-431 — conductivity / TDS / temperature, auto-ranging, with ATC.
 *
 * Accuracy is ±(3% F.S. + 1 d), so the band depends on which range the meter
 * auto-selected. A 1500 µS/cm reading on the 2000 µS range carries ±61 µS/cm;
 * the same value read on the 20 mS range would carry ten times that. The range
 * is therefore resolved from the value rather than assumed.
 *
 * Liquid only — the probe reads nothing meaningful in air.
 */
export const PCD_431: Instrument = {
  id: 'pcd431',
  model: 'PCD-431',
  maker: 'Lutron',
  ranges: [
    {
      id: 'ec_low',
      min: 0,
      max: 2000,
      unit: 'µS/cm',
      resolution: 1,
      fullScaleFraction: 0.03,
      digits: 1,
    },
    {
      id: 'ec_high',
      min: 2000,
      max: 20000,
      unit: 'µS/cm',
      resolution: 10,
      fullScaleFraction: 0.03,
      digits: 1,
    },
    {
      id: 'tds_low',
      min: 0,
      max: 2000,
      unit: 'ppm',
      resolution: 1,
      fullScaleFraction: 0.03,
      digits: 1,
    },
    {
      id: 'tds_high',
      min: 2000,
      max: 20000,
      unit: 'ppm',
      resolution: 10,
      fullScaleFraction: 0.03,
      digits: 1,
    },
  ],
  calibratedSpan: null,
};

/**
 * Pen-type salinity meter, reading ppt / % / specific gravity / temperature.
 *
 * Two-point calibrated at P1 = 7 ppt and P2 = 40 ppt — a seawater span. A 1:5
 * soil extract typically falls between 0 and 0.5 ppt, an order of magnitude
 * below P1, where the instrument is extrapolating well outside anything it was
 * adjusted against.
 *
 * Manufacturer accuracy is not published for this unit, so no band is claimed.
 */
export const SALINITY_PEN: Instrument = {
  id: 'salinity_pen',
  model: 'Pen-type salinity meter',
  maker: 'Generic',
  ranges: [],
  calibratedSpan: {
    min: 7,
    max: 40,
    unit: 'ppt',
    note: 'two_point_p1_p2',
  },
};

export const instruments = [PMS_714, PCD_431, SALINITY_PEN] as const;

/**
 * The moisture reference band, precomputed because it is a constant and is
 * referenced by nearly every comparison view.
 */
export const PMS_714_MOISTURE_UNCERTAINTY: UncertaintyBasis =
  uncertaintyForRange(PMS_714_MOISTURE_RANGE);

/**
 * Resolve the accuracy band for a reading, picking the range the meter would
 * have auto-selected. Returns null when the instrument publishes no accuracy
 * figure, or when the value falls outside every range.
 */
export function uncertaintyFor(
  instrument: Instrument,
  value: number,
  unit: string,
): UncertaintyBasis | null {
  const candidates = instrument.ranges.filter((r) => r.unit === unit);
  if (candidates.length === 0) return null;

  // Lowest range that contains the value gives the tightest honest band, which
  // is what an auto-ranging meter would have used.
  const match =
    candidates.find((r) => value >= r.min && value <= r.max) ??
    candidates[candidates.length - 1];
  if (!match) return null;
  if (value > match.max) return null;

  return uncertaintyForRange(match);
}

/**
 * Whether a salinity-pen reading sits below its calibrated span.
 *
 * Readings under P1 are recorded and shown — never blocked — but they are
 * flagged, and excluded from salinity regressions by default.
 */
export function isBelowCalibratedSpan(
  instrument: Instrument,
  value: number,
  unit: string,
): boolean {
  const span = instrument.calibratedSpan;
  if (!span || span.unit !== unit) return false;
  return value < span.min;
}
