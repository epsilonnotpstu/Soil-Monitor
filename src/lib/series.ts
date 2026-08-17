import { CHART_GAP_SECONDS } from './freshness';
import { getMetric, type MetricKey } from './metrics';
import type { EspReading, TimedEspReading } from './schemas';
import { hasTimestamp } from './schemas';

/**
 * Turning readings into chart data.
 *
 * The one rule that matters here: a gap in the record is drawn as a gap. The
 * node only runs when it is powered and joined to a hotspot, so multi-hour holes
 * are normal — and a line drawn straight across one asserts measurements that
 * were never taken. That is an invented reading, which is the exact failure this
 * project exists to avoid.
 *
 * A `null` value inside a run of readings is likewise a hole, not a zero.
 */

export type ChartRow = {
  t: number;
  /**
   * True on a synthetic row inserted to break the line across a hole in the
   * record. These are not readings and must never be counted as such — the
   * "showing N of M readings" label would otherwise overstate how much data
   * exists.
   */
  gap?: true;
} & Partial<Record<MetricKey, number | null>>;

/** Count of real readings in a row set, excluding synthetic gap markers. */
export function countReadings(rows: readonly ChartRow[]): number {
  return rows.reduce((total, row) => total + (row.gap ? 0 : 1), 0);
}

/** Read a metric off a reading via the registry, so keys stay in one place. */
export function metricValue(
  reading: EspReading,
  key: MetricKey,
): number | null {
  const value = reading[getMetric(key).sheetKey];
  return typeof value === 'number' ? value : null;
}

export function withTimestamps(
  readings: readonly EspReading[],
): TimedEspReading[] {
  return readings.filter(hasTimestamp);
}

function byTimeAscending(a: TimedEspReading, b: TimedEspReading): number {
  return Date.parse(a.timestamp) - Date.parse(b.timestamp);
}

/**
 * Build chart rows, inserting an explicit break wherever consecutive readings
 * are further apart than `gapSeconds`.
 *
 * The break is a row carrying `null` for every series. Recharts with
 * `connectNulls={false}` renders that as a discontinuity, which is what a
 * period with no data actually is.
 */
export function buildChartRows(
  readings: readonly EspReading[],
  keys: readonly MetricKey[],
  gapSeconds: number = CHART_GAP_SECONDS,
): ChartRow[] {
  const timed = withTimestamps(readings).slice().sort(byTimeAscending);
  if (timed.length === 0) return [];

  const gapMs = gapSeconds * 1000;
  const rows: ChartRow[] = [];
  let previousTime: number | null = null;

  for (const reading of timed) {
    const t = Date.parse(reading.timestamp);
    if (Number.isNaN(t)) continue;

    if (previousTime !== null && t - previousTime > gapMs) {
      const brk: ChartRow = {
        t: previousTime + (t - previousTime) / 2,
        gap: true,
      };
      for (const key of keys) brk[key] = null;
      rows.push(brk);
    }

    const row: ChartRow = { t };
    for (const key of keys) row[key] = metricValue(reading, key);
    rows.push(row);

    previousTime = t;
  }

  return rows;
}

/** Longest interval between consecutive readings, in seconds. */
export function longestGapSeconds(
  readings: readonly EspReading[],
): number | null {
  const timed = withTimestamps(readings).slice().sort(byTimeAscending);
  if (timed.length < 2) return null;

  let longest = 0;
  for (let i = 1; i < timed.length; i += 1) {
    const previous = timed[i - 1];
    const current = timed[i];
    if (!previous || !current) continue;
    const delta =
      Date.parse(current.timestamp) - Date.parse(previous.timestamp);
    if (delta > longest) longest = delta;
  }

  return longest / 1000;
}

// ---------------------------------------------------------------------------
// Ranges
// ---------------------------------------------------------------------------

export const TIME_RANGES = ['1h', '24h', '7d', '30d'] as const;
export type TimeRange = (typeof TIME_RANGES)[number];

export function isTimeRange(value: unknown): value is TimeRange {
  return (
    typeof value === 'string' &&
    (TIME_RANGES as readonly string[]).includes(value)
  );
}

const RANGE_SECONDS: Record<TimeRange, number> = {
  '1h': 3600,
  '24h': 86400,
  '7d': 7 * 86400,
  '30d': 30 * 86400,
};

export function rangeSeconds(range: TimeRange): number {
  return RANGE_SECONDS[range];
}

/** ISO lower bound for a range ending now. */
export function rangeFromIso(
  range: TimeRange,
  now: number = Date.now(),
): string {
  return new Date(now - RANGE_SECONDS[range] * 1000).toISOString();
}

// ---------------------------------------------------------------------------
// Summary values for metric cards
// ---------------------------------------------------------------------------

export type MetricSnapshot = {
  /** Newest non-null value, or null when the metric has never reported. */
  value: number | null;
  /** Instant of that value. */
  at: string | null;
  /**
   * Change from the previous non-null reading. Null when there is no earlier
   * value to compare against — never zero, which would claim "no change".
   */
  delta: number | null;
};

/**
 * Latest value and change for one metric.
 *
 * Skips nulls when looking back, so a single dropped sample does not erase the
 * delta, but never skips a zero: a zero is a measurement.
 */
export function snapshot(
  readings: readonly EspReading[],
  key: MetricKey,
): MetricSnapshot {
  const timed = withTimestamps(readings).slice().sort(byTimeAscending);

  let latestValue: number | null = null;
  let latestAt: string | null = null;
  let previousValue: number | null = null;

  for (let i = timed.length - 1; i >= 0; i -= 1) {
    const reading = timed[i];
    if (!reading) continue;

    const value = metricValue(reading, key);
    if (value === null) continue;

    if (latestValue === null) {
      latestValue = value;
      latestAt = reading.timestamp;
      continue;
    }

    previousValue = value;
    break;
  }

  return {
    value: latestValue,
    at: latestAt,
    delta:
      latestValue !== null && previousValue !== null
        ? latestValue - previousValue
        : null,
  };
}

/** True when a metric has no non-null reading anywhere in the window. */
export function hasAnyValue(
  readings: readonly EspReading[],
  key: MetricKey,
): boolean {
  return readings.some((reading) => metricValue(reading, key) !== null);
}

// ---------------------------------------------------------------------------
// Axis domains
// ---------------------------------------------------------------------------

/**
 * A padded domain for a set of values.
 *
 * Returns null when there is nothing to plot, so the caller omits the axis
 * rather than drawing an empty one anchored at zero — an axis running 0 to 1
 * under a metric that never reported implies a measurement of zero.
 */
/**
 * Round a rough interval up to a human step: 1, 2, 2.5 or 5 times a power of
 * ten. These are the intervals people read without effort.
 */
function niceStep(rough: number): number {
  if (!Number.isFinite(rough) || rough <= 0) return 1;
  const exponent = Math.floor(Math.log10(rough));
  const magnitude = 10 ** exponent;
  const base = rough / magnitude;

  const nice =
    base <= 1 ? 1 : base <= 2 ? 2 : base <= 2.5 ? 2.5 : base <= 5 ? 5 : 10;
  return nice * magnitude;
}

/**
 * A domain snapped to round numbers, with the ticks that go with it.
 *
 * Deriving ticks straight from a data-fitted domain produces axes labelled
 * 0.8 / 0.5 / 0.1 / -0.4 — unevenly spaced and awkward to read off. For a
 * figure that ends up in a thesis the axis should land on round values, so the
 * domain is widened outward to the nearest step rather than the data being
 * altered to suit it.
 */
export function niceDomain(
  min: number,
  max: number,
  targetTicks = 5,
): { domain: [number, number]; ticks: number[] } | null {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;

  if (min === max) {
    const nudge = Math.abs(min) > 0 ? Math.abs(min) * 0.1 : 1;
    return niceDomain(min - nudge, max + nudge, targetTicks);
  }

  const step = niceStep((max - min) / Math.max(1, targetTicks));
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;

  // Steps like 0.1 accumulate binary error, so each tick is rounded back to the
  // precision the step itself implies.
  const decimals = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  const round = (value: number) => Number(value.toFixed(decimals));

  const ticks: number[] = [];
  for (let value = lo; value <= hi + step / 2; value += step) {
    ticks.push(round(value));
  }

  return { domain: [round(lo), round(hi)], ticks };
}

export function valueDomain(
  values: readonly (number | null)[],
  paddingFraction = 0.08,
  /**
   * Physical floor the axis may not go below. Padding an auto domain otherwise
   * pushes the lower bound under the floor and prints impossible tick labels —
   * a TDS axis reading "-46 ppm" describes a measurement that cannot exist.
   */
  floor: number | null = null,
): [number, number] | null {
  const present = values.filter((v): v is number => v !== null);
  if (present.length === 0) return null;

  let min = present[0] ?? 0;
  let max = min;
  for (const value of present) {
    if (value < min) min = value;
    if (value > max) max = value;
  }

  const clamp = (value: number) =>
    floor !== null && value < floor ? floor : value;

  if (min === max) {
    // A flat series still needs a visible band, or the line sits on the axis.
    const nudge = Math.abs(min) > 0 ? Math.abs(min) * 0.05 : 0.5;
    return [clamp(min - nudge), max + nudge];
  }

  const padding = (max - min) * paddingFraction;
  return [clamp(min - padding), max + padding];
}
