import type { MetricKey } from './metrics';
import { countReadings, type ChartRow } from './series';

/**
 * Chart decimation.
 *
 * Thirty days at one write per 30 s is roughly 86,000 readings. No chart can
 * draw that many points meaningfully, and attempting it produces a solid band
 * rather than a trace. So the series is decimated for display.
 *
 * This is the one place the app shows something other than every measurement it
 * holds, so two rules apply. First, the algorithm preserves extremes rather than
 * averaging them away — a moisture spike during a wet period is the single most
 * useful feature on the chart and smoothing it out would hide the thing the
 * student is looking for. Second, the UI states how many of how many readings
 * are drawn whenever decimation is active, so the reader is never misled about
 * what they are seeing. Analysis and export always use the full set.
 *
 * Largest-Triangle-Three-Buckets is used because it keeps peaks and troughs that
 * uniform sampling drops.
 */

/** Above this many points a chart is decimated for display. */
export const CHART_POINT_BUDGET = 1200;

type Indexed = { index: number; x: number; y: number };

/**
 * Select representative indices from a contiguous run using LTTB.
 *
 * Operates on a single driving series. Whole rows are kept, so every series
 * stays aligned on the same x values — decimating each series independently
 * would put different lines on different x positions and make crosshair
 * readings meaningless.
 */
function lttbIndices(points: readonly Indexed[], threshold: number): number[] {
  const n = points.length;
  if (threshold >= n || threshold < 3) {
    return points.map((p) => p.index);
  }

  const first = points[0];
  const last = points[n - 1];
  if (!first || !last) return points.map((p) => p.index);

  const selected: number[] = [first.index];
  const bucketSize = (n - 2) / (threshold - 2);
  let previous = first;

  for (let i = 0; i < threshold - 2; i += 1) {
    const rangeStart = Math.floor((i + 1) * bucketSize) + 1;
    const rangeEnd = Math.min(Math.floor((i + 2) * bucketSize) + 1, n - 1);

    // Average of the next bucket forms the third vertex of the triangle.
    const nextStart = rangeEnd;
    const nextEnd = Math.min(Math.floor((i + 3) * bucketSize) + 1, n);
    let avgX = 0;
    let avgY = 0;
    let avgCount = 0;
    for (let j = nextStart; j < nextEnd; j += 1) {
      const point = points[j];
      if (!point) continue;
      avgX += point.x;
      avgY += point.y;
      avgCount += 1;
    }
    if (avgCount === 0) {
      avgX = last.x;
      avgY = last.y;
    } else {
      avgX /= avgCount;
      avgY /= avgCount;
    }

    let bestArea = -1;
    let best = points[rangeStart] ?? previous;

    for (let j = rangeStart; j < rangeEnd; j += 1) {
      const point = points[j];
      if (!point) continue;
      const area = Math.abs(
        (previous.x - avgX) * (point.y - previous.y) -
          (previous.x - point.x) * (avgY - previous.y),
      );
      if (area > bestArea) {
        bestArea = area;
        best = point;
      }
    }

    selected.push(best.index);
    previous = best;
  }

  selected.push(last.index);
  return selected;
}

export type DecimationResult = {
  rows: ChartRow[];
  /** Real readings drawn, excluding synthetic gap markers. */
  shown: number;
  /** Real readings held. */
  total: number;
  decimated: boolean;
};

/**
 * Decimate chart rows to roughly `budget` points.
 *
 * Break rows — the `null` markers that render a gap — are always kept. Dropping
 * one would silently join two runs across a hole the node did not record.
 */
export function decimateRows(
  rows: readonly ChartRow[],
  drivingKey: MetricKey | null,
  budget: number = CHART_POINT_BUDGET,
): DecimationResult {
  const total = countReadings(rows);

  if (rows.length <= budget || drivingKey === null) {
    return { rows: [...rows], shown: total, total, decimated: false };
  }

  // Split into contiguous runs at the break rows, decimate each run in
  // proportion to its length, then reassemble with the breaks intact.
  const runs: Indexed[][] = [];
  const breakIndices: number[] = [];
  let current: Indexed[] = [];

  rows.forEach((row, index) => {
    const value = row[drivingKey];
    if (value === null || value === undefined) {
      breakIndices.push(index);
      if (current.length > 0) runs.push(current);
      current = [];
      return;
    }
    current.push({ index, x: row.t, y: value });
  });
  if (current.length > 0) runs.push(current);

  const pointCount = runs.reduce((sum, run) => sum + run.length, 0);
  if (pointCount === 0) {
    return { rows: [...rows], shown: total, total, decimated: false };
  }

  const keep = new Set<number>(breakIndices);

  for (const run of runs) {
    const share = Math.max(
      3,
      Math.round((run.length / pointCount) * (budget - breakIndices.length)),
    );
    for (const index of lttbIndices(run, share)) keep.add(index);
  }

  const decimated = rows.filter((_, index) => keep.has(index));

  return {
    rows: decimated,
    shown: countReadings(decimated),
    total,
    decimated: true,
  };
}
