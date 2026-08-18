'use client';

import { useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFormat } from '@/hooks/use-format';
import { decimateRows } from '@/lib/downsample';
import { getMetric, type MetricKey } from '@/lib/metrics';
import { niceDomain, type ChartRow } from '@/lib/series';

/**
 * One sensor, one chart.
 *
 * The combined chart below it answers "how do these move together"; this
 * answers "what has this one been doing", which is the question actually asked
 * standing in a field looking at a single card. Because there is exactly one
 * series, the axis belongs to it alone and the shape is readable without a
 * legend or a crosshair.
 *
 * This is the one place in the app that fills under a line. Elsewhere a fill
 * would imply an area means something — an integral, a total — and it does not.
 * Here the fill is bounded by the metric's own axis and carries no reading of
 * its own; it exists so seven small charts on one screen stay separable at a
 * glance, which is the whole point of putting them side by side.
 *
 * Gaps break the line rather than being bridged, same rule as everywhere: a
 * straight segment across a six-hour hole asserts readings nobody took.
 *
 * Drawn points are capped well below the main chart's budget — six of these
 * render at once and each is a fraction of the size, so the extra detail would
 * cost frames and show nothing. Decimation preserves peaks, and analysis and
 * export always read every reading regardless.
 */
const PANEL_POINT_BUDGET = 400;
export function MetricChart({
  rows,
  metricKey,
  height = 132,
}: {
  rows: readonly ChartRow[];
  metricKey: MetricKey;
  height?: number;
}) {
  const t = useTranslations('chart');
  const format = useFormat();
  const reduceMotion = useReducedMotion();
  const metric = getMetric(metricKey);

  const { data, axis, count } = useMemo(() => {
    const { rows: drawn } = decimateRows(rows, metricKey, PANEL_POINT_BUDGET);

    const values: number[] = [];
    for (const row of drawn) {
      const value = row[metricKey];
      if (typeof value === 'number' && Number.isFinite(value)) {
        values.push(value);
      }
    }

    if (values.length === 0) return { data: [], axis: null, count: 0 };

    let min = Math.min(...values);
    let max = Math.max(...values);

    if (metric.domain !== 'auto') {
      [min, max] = metric.domain;
    } else if (metric.floor !== null) {
      // Without the floor an auto domain pads below it and prints a tick like
      // "-46 ppm" — a reading that cannot exist.
      min = Math.max(min, metric.floor);
    }

    return {
      data: drawn.map((row) => ({ t: row.t, value: row[metricKey] ?? null })),
      axis: niceDomain(min, max, 3),
      count: values.length,
    };
  }, [rows, metricKey, metric.domain, metric.floor]);

  if (count === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-[var(--radius-control)] border border-dashed border-border text-xs text-text-muted"
        style={{ height }}
      >
        {t('noSeriesData')}
      </div>
    );
  }

  const axisTick = {
    fill: 'var(--text-muted)',
    fontSize: 10,
    fontFamily: 'var(--font-mono)',
  } as const;

  const fillId = `metric-fill-${metricKey}`;

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={data}
          margin={{ top: 6, right: 8, bottom: 0, left: 0 }}
          accessibilityLayer
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop
                offset="0%"
                stopColor={`var(${metric.hue})`}
                stopOpacity={0.28}
              />
              <stop
                offset="100%"
                stopColor={`var(${metric.hue})`}
                stopOpacity={0.02}
              />
            </linearGradient>
          </defs>

          <CartesianGrid vertical={false} stroke="var(--grid)" />

          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tick={axisTick}
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
            minTickGap={44}
            tickFormatter={(value: number) =>
              format.dateTime(new Date(value).toISOString(), {
                hour: '2-digit',
                minute: '2-digit',
              })
            }
          />
          <YAxis
            domain={axis?.domain ?? ['auto', 'auto']}
            ticks={axis?.ticks}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            width={40}
            tickFormatter={(value: number) =>
              format.reading(value, metric.precision)
            }
          />

          <Area
            dataKey="value"
            stroke={`var(${metric.hue})`}
            strokeWidth={2}
            {...(metric.strokeDash === null
              ? {}
              : { strokeDasharray: metric.strokeDash })}
            fill={`url(#${fillId})`}
            dot={false}
            activeDot={{ r: 3, strokeWidth: 0 }}
            connectNulls={false}
            isAnimationActive={reduceMotion !== true}
            animationDuration={600}
            animationEasing="ease-out"
          />

          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: 'var(--text-muted)', strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const row = payload[0]?.payload as
                | { t?: number; value?: number | null }
                | undefined;
              if (!row || row.value === null || row.value === undefined) {
                return null;
              }

              return (
                <div className="shadow-popover rounded-[var(--radius-control)] border border-border bg-surface p-2 text-xs">
                  <p className="numeric mb-0.5 text-text-muted">
                    {format.dateTime(
                      row.t === undefined ? null : new Date(row.t).toISOString(),
                    )}
                  </p>
                  <p
                    className="numeric"
                    style={{ color: `var(${metric.hue}-ink)` }}
                  >
                    {format.reading(row.value, metric.precision)} {metric.unit}
                  </p>
                </div>
              );
            }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
