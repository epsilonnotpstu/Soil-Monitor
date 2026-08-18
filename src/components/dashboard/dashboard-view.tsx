'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { TimeSeriesChart } from '@/components/charts/time-series-chart';
import { MetricCard } from '@/components/metrics/metric-card';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { MetricCardSkeleton } from '@/components/ui/skeleton';
import {
  ALL_LOCATIONS,
  resolveLocation,
  useDashboardParams,
} from '@/hooks/use-dashboard-params';
import { useFormat } from '@/hooks/use-format';
import { ageSeconds, useNow } from '@/hooks/use-now';
import {
  useLatestReadings,
  useLocations,
  useReadings,
} from '@/hooks/use-readings';
import { CHART_POINT_BUDGET, decimateRows } from '@/lib/downsample';
import { STALE_AFTER_SECONDS } from '@/lib/freshness';
import { liveMetrics, metrics, type MetricKey } from '@/lib/metrics';
import type { EspReading } from '@/lib/schemas';
import {
  buildChartRows,
  hasAnyValue,
  snapshot,
  type MetricSnapshot,
} from '@/lib/series';
import { LocationSwitcher } from './location-switcher';
import { RangeSelector } from './range-selector';
import { RefreshControl } from './refresh-control';
import { SensorTrends } from './sensor-trends';
import { SeriesToggles } from './series-toggles';

export function DashboardView() {
  const t = useTranslations('dashboard');
  const tChart = useTranslations('chart');
  const format = useFormat();
  const queryClient = useQueryClient();
  const now = useNow();

  const { range, locationChoice, series, setParams, toggleSeries } =
    useDashboardParams();
  const [paused, setPaused] = useState(false);

  const locations = useLocations();
  const location = resolveLocation(
    locationChoice,
    locations.data?.locations ?? [],
  );

  const readings = useReadings({ range, location, paused });
  const latest = useLatestReadings(paused);

  const rows = useMemo(() => readings.data?.rows ?? [], [readings.data]);

  /**
   * Cards prefer the selected window so they can show a change since the
   * previous reading. When the window is empty — the node has been off longer
   * than the range — they fall back to the newest record that exists and wear
   * the stale treatment, which is more useful than an em dash and still honest
   * about the age.
   */
  const fallbackRow: EspReading | null = useMemo(() => {
    const candidates = latest.data?.rows ?? [];
    const scoped = location
      ? candidates.filter((row) => row.location === location)
      : candidates;

    let newest: EspReading | null = null;
    for (const row of scoped) {
      if (!row.timestamp) continue;
      if (
        !newest ||
        !newest.timestamp ||
        Date.parse(row.timestamp) > Date.parse(newest.timestamp)
      ) {
        newest = row;
      }
    }
    return newest;
  }, [latest.data, location]);

  const snapshots = useMemo(() => {
    const map = new Map<MetricKey, MetricSnapshot>();
    for (const metric of metrics) {
      const windowed = snapshot(rows, metric.key);
      map.set(
        metric.key,
        windowed.value !== null || fallbackRow === null
          ? windowed
          : snapshot([fallbackRow], metric.key),
      );
    }
    return map;
  }, [rows, fallbackRow]);

  const chartRows = useMemo(() => buildChartRows(rows, series), [rows, series]);

  const decimation = useMemo(
    () => decimateRows(chartRows, series[0] ?? null, CHART_POINT_BUDGET),
    [chartRows, series],
  );

  /** Metrics with nothing in the window, so their toggle can say so. */
  const unavailable = useMemo(() => {
    const set = new Set<MetricKey>();
    for (const metric of liveMetrics) {
      if (!hasAnyValue(rows, metric.key)) set.add(metric.key);
    }
    return set;
  }, [rows]);

  const distinctUnits = useMemo(
    () =>
      new Set(series.map((key) => metrics.find((m) => m.key === key)?.unit)),
    [series],
  );

  if (readings.isError) {
    return (
      <ErrorState
        error={readings.error}
        onRetry={() => void readings.refetch()}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <LocationSwitcher
            locations={locations.data?.locations ?? []}
            value={location}
            onChange={(next) => setParams({ loc: next ?? ALL_LOCATIONS })}
            isLoading={locations.isPending}
          />
          <RangeSelector
            value={range}
            onChange={(next) => setParams({ range: next })}
          />
        </div>

        <RefreshControl
          paused={paused}
          onPausedChange={setPaused}
          dataUpdatedAt={readings.dataUpdatedAt}
          isFetching={readings.isFetching}
          onRefresh={() => {
            void queryClient.invalidateQueries({ queryKey: ['readings'] });
          }}
        />
      </div>

      <section aria-label={t('readingsTitle')}>
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-moisture-ink uppercase">
          {t('readingsTitle')}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {readings.isPending && rows.length === 0
            ? metrics.map((metric) => <MetricCardSkeleton key={metric.key} />)
            : metrics.map((metric) => {
                const snap = snapshots.get(metric.key) ?? {
                  value: null,
                  at: null,
                  delta: null,
                };
                const age = ageSeconds(now, snap.at);

                return (
                  <MetricCard
                    key={metric.key}
                    metric={metric}
                    snapshot={snap}
                    rows={chartRows}
                    isStale={age !== null && age > STALE_AFTER_SECONDS}
                    isLoading={readings.isPending}
                  />
                );
              })}
        </div>
      </section>

      {/*
        Directly under the readings, as asked: each sensor's own trace on its
        own axis. The combined chart below keeps answering the different
        question of how the series move against one another.
      */}
      <SensorTrends readings={rows} />

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border p-4">
          <div>
            <h2 className="text-sm font-semibold tracking-wide text-rain-ink uppercase">
              {tChart('title')}
            </h2>
            <p className="mt-0.5 text-xs text-text-muted">
              {decimation.decimated
                ? tChart('decimated', {
                    shown: format.number(decimation.shown),
                    total: format.number(decimation.total),
                  })
                : tChart('showingAll', {
                    total: format.number(decimation.total),
                  })}
            </p>
          </div>
          <SeriesToggles
            available={liveMetrics.map((m) => m.key)}
            visible={series}
            onToggle={toggleSeries}
            unavailable={unavailable}
          />
        </div>

        <div className="p-4">
          <TimeSeriesChart rows={chartRows} visibleKeys={series} />

          {distinctUnits.size > 2 && (
            <p className="mt-3 text-xs text-warn">{tChart('multipleScales')}</p>
          )}
        </div>
      </Card>
    </div>
  );
}
