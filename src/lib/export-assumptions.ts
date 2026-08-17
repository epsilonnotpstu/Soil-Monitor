import { MIN_POINTS, MIN_RANGE_SPAN } from './calibration';
import { OUTLIER_THRESHOLD, OUTLIER_WINDOW } from './analysis';
import { CHART_GAP_SECONDS, STALE_AFTER_SECONDS } from './freshness';
import {
  PCD_431,
  PMS_714_MOISTURE_UNCERTAINTY,
  SALINITY_PEN,
  uncertaintyFor,
} from './instruments';
import { metrics } from './metrics';
import { PAIR_MAX_SECONDS, PAIR_WARN_SECONDS } from './pairing';
import { FIELD_UTC_OFFSET } from './normalise';
import {
  SALINITY_CLASS_BOUNDS,
  SOIL_TEXTURES,
  TDS_SCALES,
  US_PER_DS,
} from './units';

/**
 * The second sheet of every XLSX export.
 *
 * An export that loses its assumptions is worthless six months later, which is
 * exactly when the thesis gets written. Whoever opens the file then needs to
 * know what the numbers mean without having this app in front of them.
 *
 * Every row is generated from the constant the app actually uses, so the sheet
 * cannot drift out of step with the behaviour it describes. Change a threshold
 * and the next export documents the new one.
 */

export type AssumptionRow = [
  section: string,
  item: string,
  value: string,
  basis: string,
];

export function assumptionRows(context: {
  exportedAt: string;
  dataset: string;
  rowCount: number;
  filters: string;
}): AssumptionRow[] {
  const rows: AssumptionRow[] = [];

  rows.push(
    ['Export', 'Generated', context.exportedAt, 'UTC'],
    ['Export', 'Dataset', context.dataset, ''],
    ['Export', 'Rows', String(context.rowCount), 'After the filters below'],
    ['Export', 'Filters', context.filters, ''],
    [
      'Export',
      'Timestamps',
      'ISO 8601 UTC',
      `Field site is UTC${FIELD_UTC_OFFSET}; add 6 hours for local time`,
    ],
    [
      'Export',
      'Empty cells',
      'Missing reading',
      'An empty cell is a gap, never a zero. A zero is a real measurement.',
    ],
  );

  for (const metric of metrics) {
    rows.push([
      'Units',
      metric.key,
      metric.unit,
      metric.status === 'no-signal' ? 'Sensor has never reported' : '',
    ]);
  }

  rows.push(
    [
      'Conductivity',
      '1 dS/m',
      `${US_PER_DS} µS/cm`,
      'Definitional; also equals 1 mS/cm',
    ],
    [
      'TDS',
      'NaCl scale',
      String(TDS_SCALES.nacl),
      'TDS (ppm) = EC (µS/cm) × k. Confirm which scale the PCD-431 is set to.',
    ],
    ['TDS', '442 scale', String(TDS_SCALES['442']), 'Alternative k factor'],
  );

  rows.push([
    'Instruments',
    'PMS-714 moisture accuracy',
    `±${PMS_714_MOISTURE_UNCERTAINTY.plusMinus} %`,
    PMS_714_MOISTURE_UNCERTAINTY.derivation,
  ]);

  const ecLow = uncertaintyFor(PCD_431, 1000, 'µS/cm');
  const ecHigh = uncertaintyFor(PCD_431, 10000, 'µS/cm');
  if (ecLow) {
    rows.push([
      'Instruments',
      'PCD-431 EC accuracy, 2000 µS range',
      `±${ecLow.plusMinus} µS/cm`,
      ecLow.derivation,
    ]);
  }
  if (ecHigh) {
    rows.push([
      'Instruments',
      'PCD-431 EC accuracy, 20 mS range',
      `±${ecHigh.plusMinus} µS/cm`,
      ecHigh.derivation,
    ]);
  }

  if (SALINITY_PEN.calibratedSpan) {
    const span = SALINITY_PEN.calibratedSpan;
    rows.push([
      'Instruments',
      'Salinity pen calibrated span',
      `${span.min}–${span.max} ${span.unit}`,
      'Two-point calibration. A 1:5 extract at 0–0.5 ppt is below P1, where the meter extrapolates; trust PCD-431 EC instead.',
    ]);
  }

  rows.push([
    'Salinity',
    'Extract ratio',
    '1:5 soil to water',
    'Reads roughly 5–14× lower than a saturation extract (ECe)',
  ]);

  for (const [name, texture] of Object.entries(SOIL_TEXTURES)) {
    rows.push([
      'Salinity',
      `1:5 → ECe factor, ${name}`,
      String(texture.factor),
      `Published range ${texture.min}–${texture.max}; the midpoint is used unless overridden`,
    ]);
  }

  const [b1, b2, b3, b4] = SALINITY_CLASS_BOUNDS;
  rows.push(
    ['Salinity', 'Non-saline', `ECe < ${b1} dS/m`, 'Saturation extract only'],
    ['Salinity', 'Slightly saline', `${b1}–${b2} dS/m`, ''],
    ['Salinity', 'Moderately saline', `${b2}–${b3} dS/m`, ''],
    ['Salinity', 'Strongly saline', `${b3}–${b4} dS/m`, ''],
    ['Salinity', 'Very strongly saline', `> ${b4} dS/m`, ''],
    [
      'Salinity',
      'Warning',
      'ECe bands never apply to a raw 1:5 reading',
      'Applying them directly understates salinity by close to an order of magnitude',
    ],
  );

  rows.push(
    [
      'Thresholds',
      'Stale after',
      `${STALE_AFTER_SECONDS} s`,
      'Judgement: ten missed writes at one per 30 s',
    ],
    [
      'Thresholds',
      'Chart gap',
      `${CHART_GAP_SECONDS} s`,
      'Beyond this a series is broken rather than joined across the hole',
    ],
    [
      'Thresholds',
      'Pair warning',
      `${PAIR_WARN_SECONDS} s`,
      'Node and reference readings further apart may not describe the same soil',
    ],
    [
      'Thresholds',
      'Pair maximum',
      `${PAIR_MAX_SECONDS} s`,
      'Excluded from fits by default beyond this',
    ],
    [
      'Thresholds',
      'Minimum calibration points',
      String(MIN_POINTS),
      'Below this the app refuses to fit',
    ],
    [
      'Thresholds',
      'Minimum calibration span',
      `${MIN_RANGE_SPAN} percentage points`,
      'A narrower range flatters R² and predicts nothing outside itself',
    ],
    [
      'Thresholds',
      'Outlier bound',
      `${OUTLIER_THRESHOLD} robust SD`,
      'MAD-based, over a rolling median; flagged, never removed',
    ],
    [
      'Thresholds',
      'Outlier window',
      `${OUTLIER_WINDOW} readings`,
      'Counted in readings, not time, because sampling is irregular',
    ],
  );

  for (const metric of metrics) {
    rows.push([
      'Outlier noise floor',
      metric.key,
      `${metric.noiseFloor} ${metric.unit}`,
      metric.key === 'moisture'
        ? 'Instrument-derived: the PMS-714 cannot resolve smaller'
        : 'Judgement — see docs/ASSUMPTIONS.md',
    ]);
  }

  return rows;
}

export const ASSUMPTION_HEADERS = [
  'Section',
  'Item',
  'Value',
  'Basis',
] as const;
