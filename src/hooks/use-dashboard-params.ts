'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { usePathname, useRouter } from '@/i18n/navigation';
import { liveMetrics, type MetricKey } from '@/lib/metrics';
import { isTimeRange, type TimeRange } from '@/lib/series';

/**
 * Dashboard view state lives in the URL.
 *
 * Location, range and the visible series together define exactly what is on
 * screen, so putting all three in the query string makes any view a link that
 * reproduces itself. Keeping them in component state would make every chart
 * unshareable and lose it on reload.
 */
export const DEFAULT_RANGE: TimeRange = '24h';

/** Explicit "show every point" value for the `loc` parameter. */
export const ALL_LOCATIONS = 'all';

/**
 * Moisture and soil temperature by default: the two series the calibration work
 * is actually about, and two distinct units, which is what the chart can show
 * with fully ticked axes.
 */
export const DEFAULT_SERIES: MetricKey[] = ['moisture', 'soil_temp_c'];

const liveKeys = new Set<MetricKey>(liveMetrics.map((m) => m.key));

function parseSeries(raw: string | null): MetricKey[] {
  if (raw === null) return DEFAULT_SERIES;

  const parsed = raw
    .split(',')
    .map((part) => part.trim())
    .filter((part): part is MetricKey => liveKeys.has(part as MetricKey));

  // An empty or fully invalid list falls back rather than rendering an axis-less
  // chart, which would look broken rather than deliberate.
  return parsed.length > 0 ? parsed : DEFAULT_SERIES;
}

export function useDashboardParams() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const rawRange = searchParams.get('range');
  const range: TimeRange = isTimeRange(rawRange) ? rawRange : DEFAULT_RANGE;
  /**
   * Three states, not two:
   *   null       — nothing chosen, so the caller picks the most recently active
   *                point rather than mixing every location's readings together
   *   ALL_LOCATIONS — the user explicitly asked for all of them
   *   "P-01"     — a specific point
   *
   * The explicit sentinel matters: if "all" were represented by removing the
   * parameter, the auto-selection would immediately override the user's choice
   * and the option would be unselectable.
   */
  const locationChoice = searchParams.get('loc');
  const seriesParam = searchParams.get('series');

  const series = useMemo(() => parseSeries(seriesParam), [seriesParam]);

  const setParams = useCallback(
    (next: {
      range?: TimeRange;
      loc?: string | null;
      series?: readonly MetricKey[];
    }) => {
      const params = new URLSearchParams(searchParams.toString());

      if (next.range !== undefined) params.set('range', next.range);

      if (next.loc !== undefined) {
        if (next.loc === null) params.delete('loc');
        else params.set('loc', next.loc);
      }

      if (next.series !== undefined) {
        if (next.series.length === 0) params.delete('series');
        else params.set('series', next.series.join(','));
      }

      const qs = params.toString();
      // replace, not push: changing a filter should not stack history entries
      // that the back button then has to walk through one at a time.
      router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const toggleSeries = useCallback(
    (key: MetricKey) => {
      const next = series.includes(key)
        ? series.filter((k) => k !== key)
        : [...series, key];
      setParams({ series: next });
    },
    [series, setParams],
  );

  return { range, locationChoice, series, setParams, toggleSeries };
}

/**
 * Resolve the location actually being viewed.
 *
 * Defaults to the most recently active point rather than to every location at
 * once. Mixing points in one set of metric cards would present readings from
 * different plots as though they described the same soil.
 */
export function resolveLocation(
  choice: string | null,
  locations: readonly { location: string; lastSeen: string | null }[],
): string | null {
  if (choice === ALL_LOCATIONS) return null;
  if (choice !== null) return choice;

  let newest: { location: string; lastSeen: string | null } | null = null;
  for (const candidate of locations) {
    if (candidate.lastSeen === null) continue;
    if (
      newest?.lastSeen == null ||
      Date.parse(candidate.lastSeen) > Date.parse(newest.lastSeen)
    ) {
      newest = candidate;
    }
  }

  return newest?.location ?? null;
}
