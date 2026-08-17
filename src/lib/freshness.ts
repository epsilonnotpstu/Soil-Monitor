/**
 * Data freshness.
 *
 * A dashboard that presents two-day-old numbers as live is worse than one that
 * shows nothing, so staleness is a first-class state rather than a detail in a
 * tooltip.
 *
 * ASSUMPTION (flagged, not buried): the node writes every 30 s when it is
 * running, so a gap beyond 5 minutes means ten consecutive writes were missed —
 * comfortably past noise, and short enough to notice during a lab session. The
 * node is only powered when the student joins it to a phone hotspot, so being
 * stale is normal and expected, not an error.
 */
export const STALE_AFTER_SECONDS = 5 * 60;

/**
 * Longest interval that is drawn as a continuous line. Beyond this the series is
 * split, because a straight line across a six-hour hole is an invented
 * measurement — it asserts values that were never recorded.
 */
export const CHART_GAP_SECONDS = 5 * 60;

export type Freshness = 'live' | 'stale' | 'never';

export function freshnessFromAge(ageSeconds: number | null): Freshness {
  if (ageSeconds === null) return 'never';
  return ageSeconds <= STALE_AFTER_SECONDS ? 'live' : 'stale';
}
