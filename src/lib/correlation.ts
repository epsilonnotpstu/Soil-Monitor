import { fieldDate } from './analysis';
import type { MetricKey } from './metrics';
import type { EspReading } from './schemas';
import { metricValue, withTimestamps } from './series';

/**
 * Correlation between metrics, and the soil-versus-air temperature lag.
 *
 * Both carry the same caveat, stated wherever they are displayed: this node
 * samples irregularly, so a correlation here is weaker evidence than the same
 * number over an evenly sampled series. Long stretches with no data mean the
 * coefficient describes the periods the node happened to be running, which are
 * not a random sample of conditions — it runs when someone is in the field,
 * which is daytime, which is warm.
 *
 * The n behind every coefficient is therefore always returned alongside it.
 */

export type CorrelationCell = {
  a: MetricKey;
  b: MetricKey;
  /** Pearson r over rows where both metrics reported, or null. */
  r: number | null;
  /** Rows contributing to this cell. */
  n: number;
};

function pearsonOf(pairs: readonly [number, number][]): number | null {
  if (pairs.length < 3) return null;

  let sumA = 0;
  let sumB = 0;
  for (const [a, b] of pairs) {
    sumA += a;
    sumB += b;
  }
  const meanA = sumA / pairs.length;
  const meanB = sumB / pairs.length;

  let sab = 0;
  let saa = 0;
  let sbb = 0;
  for (const [a, b] of pairs) {
    const da = a - meanA;
    const db = b - meanB;
    sab += da * db;
    saa += da * da;
    sbb += db * db;
  }

  const denominator = Math.sqrt(saa * sbb);
  // One metric never varied. Correlation is undefined, which is not zero.
  if (denominator === 0) return null;

  return sab / denominator;
}

/**
 * Pairwise correlation across metrics.
 *
 * Pairwise-complete: each cell uses the rows where *that pair* both reported,
 * rather than dropping any row with a gap anywhere. With a dead light sensor,
 * listwise deletion would empty the entire matrix.
 */
export function correlationMatrix(
  readings: readonly EspReading[],
  keys: readonly MetricKey[],
): CorrelationCell[] {
  const cells: CorrelationCell[] = [];

  for (const a of keys) {
    for (const b of keys) {
      const pairs: [number, number][] = [];
      for (const reading of readings) {
        const valueA = metricValue(reading, a);
        const valueB = metricValue(reading, b);
        if (valueA === null || valueB === null) continue;
        pairs.push([valueA, valueB]);
      }
      cells.push({ a, b, r: pearsonOf(pairs), n: pairs.length });
    }
  }

  return cells;
}

// ---------------------------------------------------------------------------
// Soil / air temperature lag
// ---------------------------------------------------------------------------

export type LagPoint = {
  lagHours: number;
  r: number | null;
  n: number;
};

/**
 * Hourly means for a metric, keyed by field-local hour.
 *
 * Resampling is necessary before any lag analysis: shifting an irregular series
 * by "one lag step" would shift by a different duration each time. Hours with
 * no readings are absent from the map rather than zero-filled, so a lag pairing
 * simply has fewer contributing hours instead of being fed invented values.
 */
export function hourlyMeans(
  readings: readonly EspReading[],
  key: MetricKey,
): Map<number, number> {
  const buckets = new Map<number, { sum: number; count: number }>();

  for (const reading of withTimestamps(readings)) {
    const value = metricValue(reading, key);
    if (value === null) continue;

    // Truncate to the hour, in absolute time, so lag steps are exactly 1 hour.
    const hourStart = Math.floor(Date.parse(reading.timestamp) / 3_600_000);
    const bucket = buckets.get(hourStart);
    if (bucket) {
      bucket.sum += value;
      bucket.count += 1;
    } else {
      buckets.set(hourStart, { sum: value, count: 1 });
    }
  }

  const means = new Map<number, number>();
  for (const [hour, { sum, count }] of buckets) {
    means.set(hour, sum / count);
  }
  return means;
}

/**
 * Cross-correlation of two metrics at hourly lags.
 *
 * Each lag pairs `a` at hour h with `b` at hour h − lag, so a **positive lag
 * means `a` lags `b`**: `crossCorrelation(soil, air)` peaking at +3 h says soil
 * temperature now resembles air temperature three hours ago, i.e. soil follows
 * air by three hours.
 *
 * Soil lags air because the ground has thermal mass, so finding that lag is
 * confirmation the DS18B20 is genuinely buried rather than sitting in the sun
 * beside the board — which is the question this panel exists to answer. A lag
 * of zero would suggest the probe is measuring air.
 *
 * Each lag reports its own n, because the further the shift, the fewer hours
 * overlap.
 */
export function crossCorrelation(
  readings: readonly EspReading[],
  keyA: MetricKey,
  keyB: MetricKey,
  maxLagHours = 12,
): LagPoint[] {
  const seriesA = hourlyMeans(readings, keyA);
  const seriesB = hourlyMeans(readings, keyB);

  const points: LagPoint[] = [];

  for (let lag = -maxLagHours; lag <= maxLagHours; lag += 1) {
    const pairs: [number, number][] = [];

    for (const [hour, valueA] of seriesA) {
      const valueB = seriesB.get(hour - lag);
      if (valueB === undefined) continue;
      pairs.push([valueA, valueB]);
    }

    points.push({ lagHours: lag, r: pearsonOf(pairs), n: pairs.length });
  }

  return points;
}

/**
 * The lag with the strongest positive correlation.
 *
 * Only lags with enough overlapping hours are considered; a coefficient built
 * from three hours is noise, and at the extremes of the range that is exactly
 * what remains.
 */
export function peakLag(
  points: readonly LagPoint[],
  minimumN = 12,
): LagPoint | null {
  let best: LagPoint | null = null;

  for (const point of points) {
    if (point.r === null || point.n < minimumN) continue;
    if (best === null || point.r > (best.r ?? -Infinity)) best = point;
  }

  return best;
}

// ---------------------------------------------------------------------------
// Coverage, for the correlation caveat
// ---------------------------------------------------------------------------

/**
 * How many distinct field days and hours the readings span.
 *
 * A correlation over readings from a single afternoon says nothing about a
 * daily cycle, and the matrix says so using these counts.
 */
export function coverage(readings: readonly EspReading[]): {
  days: number;
  hoursOfDay: number;
  rows: number;
} {
  const days = new Set<string>();
  const hours = new Set<number>();

  for (const reading of withTimestamps(readings)) {
    days.add(fieldDate(reading.timestamp));
    hours.add(new Date(reading.timestamp).getUTCHours());
  }

  return { days: days.size, hoursOfDay: hours.size, rows: readings.length };
}
