import { getMetric, type MetricKey } from './metrics';
import type { EspReading } from './schemas';
import { metricValue, withTimestamps } from './series';

/**
 * Analysis computations.
 *
 * Every panel in the analysis view states what it assumes, and the assumptions
 * live here rather than in the components. Two run through all of it:
 *
 * 1. The node samples irregularly — it only runs when powered and on a hotspot.
 *    Anything that treats readings as evenly spaced (correlation, a rolling
 *    window, a daily mean) is therefore weaker evidence than the same statistic
 *    over a regular series, and the n behind it is always reported.
 *
 * 2. A missing reading and a zero are different facts, and neither is invented.
 *    Nothing here interpolates to fill a gap.
 */

/** Field timezone. Hour-of-day and day buckets are meaningless in any other. */
const FIELD_TIMEZONE = 'Asia/Dhaka';

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: FIELD_TIMEZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const hourFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: FIELD_TIMEZONE,
  hour: '2-digit',
  hour12: false,
});

/** Calendar date at the field site, as YYYY-MM-DD. */
export function fieldDate(iso: string): string {
  return dayFormatter.format(new Date(iso));
}

/** Hour of day at the field site, 0-23. */
export function fieldHour(iso: string): number {
  return Number(hourFormatter.format(new Date(iso)));
}

// ---------------------------------------------------------------------------
// Order statistics
// ---------------------------------------------------------------------------

/**
 * Percentile by linear interpolation between order statistics.
 *
 * This is the R type-7 / Excel PERCENTILE.INC definition. There are nine
 * competing definitions and they disagree on small samples, so the one in use
 * is named rather than left implicit.
 */
export function percentile(
  sorted: readonly number[],
  fraction: number,
): number | null {
  if (sorted.length === 0) return null;
  if (sorted.length === 1) return sorted[0] ?? null;

  const position = (sorted.length - 1) * fraction;
  const lower = Math.floor(position);
  const upper = Math.ceil(position);
  const low = sorted[lower];
  const high = sorted[upper];
  if (low === undefined || high === undefined) return null;
  if (lower === upper) return low;

  return low + (high - low) * (position - lower);
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  return percentile(
    [...values].sort((a, b) => a - b),
    0.5,
  );
}

/**
 * Median absolute deviation, scaled to estimate a standard deviation.
 *
 * 1.4826 is the constant that makes MAD a consistent estimator of σ for normal
 * data. MAD is used instead of the sample SD because an SD is inflated by the
 * very outliers being looked for — a single wild point widens the threshold
 * enough to hide itself.
 */
export const MAD_TO_SD = 1.4826;

export function madScale(values: readonly number[]): number | null {
  const med = median(values);
  if (med === null) return null;
  const deviations = values.map((v) => Math.abs(v - med));
  const mad = median(deviations);
  if (mad === null) return null;
  return mad * MAD_TO_SD;
}

/**
 * Consistency factor making mean absolute deviation an estimator of σ for
 * normal data: sqrt(π/2).
 */
export const MEANAD_TO_SD = 1.2533;

/**
 * Fallback scale for a window where MAD collapses to zero.
 *
 * Once more than half the values in a window are identical — which happens
 * constantly here, since the ADC quantises and the soil barely moves between
 * two readings thirty seconds apart — MAD, IQR and every other order-statistic
 * scale become exactly zero. Dividing by that would make every non-identical
 * reading infinitely deviant.
 *
 * Mean absolute deviation is less robust but does not collapse, so it takes
 * over only in that degenerate case.
 */
export function meanAbsoluteDeviationScale(
  values: readonly number[],
): number | null {
  const med = median(values);
  if (med === null || values.length === 0) return null;
  const total = values.reduce((sum, v) => sum + Math.abs(v - med), 0);
  return (total / values.length) * MEANAD_TO_SD;
}

// ---------------------------------------------------------------------------
// Data quality
// ---------------------------------------------------------------------------

export type QualityStat = {
  key: MetricKey;
  /** Rows in the window, whether or not this metric reported. */
  rows: number;
  /** Rows carrying a value for this metric. */
  present: number;
  missing: number;
  /** 0-1. Null when there were no rows at all to judge against. */
  missingRate: number | null;
  /** Longest interval between consecutive readings of this metric, seconds. */
  longestGapSeconds: number | null;
  firstSeen: string | null;
  lastSeen: string | null;
  /** Readings per field-local day, oldest first. */
  perDay: { date: string; count: number }[];
  /** True when the metric never reported once in the window. */
  silent: boolean;
};

export function dataQuality(
  readings: readonly EspReading[],
  keys: readonly MetricKey[],
): QualityStat[] {
  const timed = withTimestamps(readings).sort(
    (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp),
  );

  return keys.map((key) => {
    let present = 0;
    let longestGap: number | null = null;
    let previousAt: number | null = null;
    let firstSeen: string | null = null;
    let lastSeen: string | null = null;
    const perDay = new Map<string, number>();

    for (const reading of timed) {
      const value = metricValue(reading, key);
      if (value === null) continue;

      present += 1;
      firstSeen ??= reading.timestamp;
      lastSeen = reading.timestamp;

      const date = fieldDate(reading.timestamp);
      perDay.set(date, (perDay.get(date) ?? 0) + 1);

      const at = Date.parse(reading.timestamp);
      if (previousAt !== null) {
        const gap = (at - previousAt) / 1000;
        if (longestGap === null || gap > longestGap) longestGap = gap;
      }
      previousAt = at;
    }

    const rows = timed.length;

    return {
      key,
      rows,
      present,
      missing: rows - present,
      missingRate: rows === 0 ? null : (rows - present) / rows,
      longestGapSeconds: longestGap,
      firstSeen,
      lastSeen,
      perDay: [...perDay.entries()]
        .map(([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date)),
      silent: present === 0,
    };
  });
}

// ---------------------------------------------------------------------------
// Diurnal profile
// ---------------------------------------------------------------------------

export type DiurnalBucket = {
  hour: number;
  n: number;
  mean: number | null;
  p25: number | null;
  median: number | null;
  p75: number | null;
};

/**
 * Mean and interquartile band by hour of day, in field time.
 *
 * Reveals whether the node is tracking a real daily cycle or drifting. Hours
 * with no readings are returned with n = 0 and null statistics rather than
 * being omitted, so a gap in coverage is visible as a gap in the profile
 * instead of the curve quietly closing over it.
 */
export function diurnalProfile(
  readings: readonly EspReading[],
  key: MetricKey,
): DiurnalBucket[] {
  const buckets = new Map<number, number[]>();
  for (let hour = 0; hour < 24; hour += 1) buckets.set(hour, []);

  for (const reading of withTimestamps(readings)) {
    const value = metricValue(reading, key);
    if (value === null) continue;
    buckets.get(fieldHour(reading.timestamp))?.push(value);
  }

  return [...buckets.entries()]
    .map(([hour, values]) => {
      if (values.length === 0) {
        return { hour, n: 0, mean: null, p25: null, median: null, p75: null };
      }
      const sorted = [...values].sort((a, b) => a - b);
      const total = values.reduce((sum, v) => sum + v, 0);
      return {
        hour,
        n: values.length,
        mean: total / values.length,
        p25: percentile(sorted, 0.25),
        median: percentile(sorted, 0.5),
        p75: percentile(sorted, 0.75),
      };
    })
    .sort((a, b) => a.hour - b.hour);
}

// ---------------------------------------------------------------------------
// Daily summaries
// ---------------------------------------------------------------------------

export type DailySummary = {
  date: string;
  key: MetricKey;
  count: number;
  min: number;
  max: number;
  mean: number;
};

export function dailySummaries(
  readings: readonly EspReading[],
  key: MetricKey,
): DailySummary[] {
  const byDate = new Map<string, number[]>();

  for (const reading of withTimestamps(readings)) {
    const value = metricValue(reading, key);
    if (value === null) continue;
    const date = fieldDate(reading.timestamp);
    const bucket = byDate.get(date);
    if (bucket) bucket.push(value);
    else byDate.set(date, [value]);
  }

  return [...byDate.entries()]
    .map(([date, values]) => ({
      date,
      key,
      count: values.length,
      min: Math.min(...values),
      max: Math.max(...values),
      mean: values.reduce((sum, v) => sum + v, 0) / values.length,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// ---------------------------------------------------------------------------
// Outliers
// ---------------------------------------------------------------------------

/** Deviation beyond which a point is listed for review. */
export const OUTLIER_THRESHOLD = 3;

/** Readings either side of a point that form its comparison window. */
export const OUTLIER_WINDOW = 11;

export type Outlier = {
  id: string;
  timestamp: string;
  key: MetricKey;
  value: number;
  localMedian: number;
  /** Robust z-score: distance from the local median in MAD-estimated SDs. */
  deviation: number;
};

/**
 * Points that sit far from their local neighbourhood.
 *
 * Flagged, never removed. The student decides what is an outlier; the app only
 * points. A moisture spike during a wet period is context, not error, and the
 * app has no way to tell the two apart.
 *
 * The window is counted in readings, not in time, because the node samples
 * irregularly — a fixed-duration window would be empty across a gap and dense
 * during a session. That is a deliberate trade: a point either side of a
 * multi-hour gap is compared against readings that may be hours away.
 *
 * Two conditions must both hold, and neither alone is sufficient:
 *
 * 1. The point is more than `threshold` robust SDs from its **rolling local
 *    median**. The median is local so a trend does not flag its own slope; the
 *    scale is taken from the **whole window**, because a local scale collapses
 *    on quantised data and turns an ordinary one-step wobble into many sigma.
 *
 * 2. The point departs from that median by more than the metric's noise floor
 *    in absolute terms. Without this the review fills with quantisation noise:
 *    real readings here step between 38.0 and 39.1 with nothing wrong, and a
 *    1.1 pp move is far inside what the reference meter itself can resolve.
 *
 * Runs of expected zeros are excluded by domain knowledge rather than by
 * statistics, because statistically they are indistinguishable from a real
 * anomaly. A TDS probe in air reads a long run of exact zeros; the one reading
 * where it entered liquid is the useful measurement in that series, not an
 * error, and no scale estimator can tell that from a genuine spike. The metric
 * registry declares which metrics behave this way.
 */
export function findOutliers(
  readings: readonly EspReading[],
  key: MetricKey,
  options: { threshold?: number; window?: number; noiseFloor?: number } = {},
): Outlier[] {
  const threshold = options.threshold ?? OUTLIER_THRESHOLD;
  const window = options.window ?? OUTLIER_WINDOW;
  const half = Math.floor(window / 2);
  const expectsZeroRuns = getMetric(key).expectedZeroNote !== null;

  const metric = getMetric(key);
  const noiseFloor = options.noiseFloor ?? metric.noiseFloor;

  const points = withTimestamps(readings)
    .sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp))
    .flatMap((reading) => {
      const value = metricValue(reading, key);
      return value === null
        ? []
        : [{ id: reading.id, timestamp: reading.timestamp, value }];
    });

  if (points.length < window) return [];

  /*
   * Scale over the entire window, matching the conventional reading of "3 SD
   * from a rolling median": the median tracks the trend, the SD describes the
   * series. MAD first, mean absolute deviation only when MAD collapses.
   */
  const allValues = points.map((p) => p.value);
  const robustGlobal = madScale(allValues);
  const globalScale =
    robustGlobal !== null && robustGlobal > 0
      ? robustGlobal
      : (meanAbsoluteDeviationScale(allValues) ?? 0);

  if (globalScale === 0) return [];

  const outliers: Outlier[] = [];

  for (let i = 0; i < points.length; i += 1) {
    const point = points[i];
    if (!point) continue;

    const start = Math.max(0, i - half);
    const end = Math.min(points.length, i + half + 1);
    const neighbourhood = points.slice(start, end).map((p) => p.value);

    const localMedian = median(neighbourhood);
    if (localMedian === null) continue;

    // Declared-normal zero runs are not anomalies. The reading that leaves the
    // run is the measurement, not the error.
    if (expectsZeroRuns && localMedian === 0) continue;

    const departure = Math.abs(point.value - localMedian);

    // Smaller than the instrument can resolve is not worth anyone's attention,
    // however many sigma the arithmetic produces.
    if (departure < noiseFloor) continue;

    const deviation = departure / globalScale;
    if (deviation <= threshold) continue;

    outliers.push({
      id: point.id,
      timestamp: point.timestamp,
      key,
      value: point.value,
      localMedian,
      deviation,
    });
  }

  return outliers;
}

/** Metrics worth scanning for outliers, skipping those with no signal. */
export function outlierCandidates(keys: readonly MetricKey[]): MetricKey[] {
  return keys.filter((key) => getMetric(key).status === 'live');
}
