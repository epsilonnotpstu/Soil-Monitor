'use client';

import { useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  Brush,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFormat } from '@/hooks/use-format';
import { CHART_POINT_BUDGET, decimateRows } from '@/lib/downsample';
import { getMetric, type MetricKey } from '@/lib/metrics';
import { valueDomain, type ChartRow } from '@/lib/series';
import { cn } from '@/lib/utils';
import { useAnimatedDomain } from './use-animated-domain';

/**
 * The main multi-series time chart.
 *
 * Chart furniture follows the brief: no vertical gridlines, one hairline per Y
 * tick at 8% opacity, no chart border, 2px strokes, and no area fills. The only
 * fill anywhere in the app is the reference uncertainty band on the comparison
 * charts, which means something.
 *
 * Series are grouped onto one Y axis per unit, because plotting °C and ppm
 * against a shared scale would be meaningless. Two axes are drawn; beyond that
 * the extra axes still scale their series correctly but are not ticked, and the
 * caller warns the reader to take exact values from the crosshair.
 */

/** Above this many drawn points the axis domain snaps instead of interpolating. */
const ANIMATE_DOMAIN_MAX_POINTS = 1500;

export type TimeSeriesChartProps = {
  rows: readonly ChartRow[];
  visibleKeys: readonly MetricKey[];
  height?: number;
  showBrush?: boolean;
  className?: string;
  onDecimation?: (info: {
    shown: number;
    total: number;
    decimated: boolean;
  }) => void;
};

export function TimeSeriesChart({
  rows,
  visibleKeys,
  height = 360,
  showBrush = true,
  className,
}: TimeSeriesChartProps) {
  const t = useTranslations('metrics');
  const tChart = useTranslations('chart');
  const format = useFormat();
  const reduceMotion = useReducedMotion();

  const drivingKey = visibleKeys[0] ?? null;

  const { rows: drawn } = useMemo(
    () => decimateRows(rows, drivingKey, CHART_POINT_BUDGET),
    [rows, drivingKey],
  );

  /** One axis per distinct unit among the visible series. */
  const unitGroups = useMemo(() => {
    const groups = new Map<string, MetricKey[]>();
    for (const key of visibleKeys) {
      const unit = getMetric(key).unit;
      groups.set(unit, [...(groups.get(unit) ?? []), key]);
    }
    return [...groups.entries()].map(([unit, keys]) => ({ unit, keys }));
  }, [visibleKeys]);

  /**
   * Domains are computed from the full row set, not the decimated one, so
   * zooming the brush never rescales the axis to a subset and makes two views
   * look comparable when they are not.
   */
  const domains = useMemo(
    () =>
      unitGroups.map(({ unit, keys }) => {
        const values = rows.flatMap((row) =>
          keys.map((key) => row[key] ?? null),
        );
        const metric = keys[0] ? getMetric(keys[0]) : null;
        // A metric with a physical bound uses it, so a humidity axis does not
        // imply readings above 100%.
        const fixed =
          metric && metric.domain !== 'auto' && keys.length === 1
            ? (metric.domain as readonly [number, number])
            : null;
        // Ticks are written at the precision of the series on that axis. A soil
        // temperature axis labelled 28.395 claims a resolution the DS18B20 does
        // not have.
        const precision = Math.max(
          ...keys.map((key) => getMetric(key).precision),
        );
        // The axis may not sink below the tightest physical floor of the
        // series sharing it.
        const floors = keys
          .map((key) => getMetric(key).floor)
          .filter((f): f is number => f !== null);
        const floor =
          floors.length === keys.length ? Math.min(...floors) : null;

        return {
          unit,
          precision,
          domain: fixed ?? valueDomain(values, 0.08, floor),
        };
      }),
    [unitGroups, rows],
  );

  const animateDomain =
    reduceMotion !== true && drawn.length <= ANIMATE_DOMAIN_MAX_POINTS;
  const primary = domains[0]?.domain ?? null;
  const secondary = domains[1]?.domain ?? null;
  const animatedPrimary = useAnimatedDomain(primary, {
    enabled: animateDomain,
  });
  const animatedSecondary = useAnimatedDomain(secondary, {
    enabled: animateDomain,
  });

  if (drawn.length === 0 || visibleKeys.length === 0) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-[var(--radius-card)] border border-border bg-surface text-sm text-text-muted',
          className,
        )}
        style={{ height }}
      >
        {tChart('empty')}
      </div>
    );
  }

  const axisTick = {
    fill: 'var(--text-muted)',
    fontSize: 11,
    fontFamily: 'var(--font-mono)',
  } as const;

  return (
    <div className={className} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={drawn as ChartRow[]}
          margin={{ top: 8, right: 16, bottom: showBrush ? 4 : 0, left: 0 }}
          accessibilityLayer
        >
          {/* One hairline per Y tick, no vertical rules. */}
          <CartesianGrid
            vertical={false}
            stroke="var(--grid)"
            strokeWidth={1}
          />

          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(value: number) =>
              format.dateTime(new Date(value).toISOString(), {
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              })
            }
            tick={axisTick}
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
            minTickGap={48}
          />

          {domains.map(({ unit, domain, precision }, index) => (
            <YAxis
              key={unit}
              yAxisId={unit}
              orientation={index === 1 ? 'right' : 'left'}
              domain={
                (index === 0
                  ? (animatedPrimary ?? domain)
                  : index === 1
                    ? (animatedSecondary ?? domain)
                    : domain) ?? ['auto', 'auto']
              }
              // Only two axes are ticked; further ones still scale their series
              // correctly but would crowd the plot area if drawn.
              hide={index > 1}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={index > 1 ? 0 : 52}
              tickFormatter={(value: number) =>
                format.reading(value, precision)
              }
            />
          ))}

          <Tooltip
            // The crosshair may ease, but the readout never lags behind it.
            isAnimationActive={false}
            cursor={{
              stroke: 'var(--text-muted)',
              strokeWidth: 1,
              strokeDasharray: '3 3',
            }}
            content={({ active, payload, label }) => {
              if (!active || !payload || payload.length === 0) return null;
              const instant =
                typeof label === 'number'
                  ? new Date(label).toISOString()
                  : null;

              return (
                <div className="shadow-popover min-w-44 rounded-[var(--radius-control)] border border-border bg-surface p-2.5">
                  <p className="numeric mb-1.5 text-xs text-text-muted">
                    {format.dateTime(instant, {
                      dateStyle: 'medium',
                      timeStyle: 'medium',
                    })}
                  </p>
                  <ul className="flex flex-col gap-1">
                    {payload.map((entry) => {
                      const key = entry.dataKey as MetricKey | undefined;
                      if (!key) return null;
                      const metric = getMetric(key);
                      const value =
                        typeof entry.value === 'number' ? entry.value : null;

                      return (
                        <li
                          key={key}
                          className="flex items-baseline justify-between gap-4 text-xs"
                        >
                          <span className="flex items-center gap-1.5 text-text-muted">
                            <span
                              className="h-2.5 w-0.5 rounded-full"
                              style={{ backgroundColor: `var(${metric.hue})` }}
                              aria-hidden
                            />
                            {t(`${metric.i18nKey}.label`)}
                          </span>
                          <span className="numeric text-text">
                            {format.reading(value, metric.precision)}
                            <span className="ml-1 text-text-muted">
                              {metric.unit}
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            }}
          />

          {visibleKeys.map((key) => {
            const metric = getMetric(key);
            const group = domains.find((d) => d.unit === metric.unit);
            return (
              <Line
                key={key}
                yAxisId={group?.unit ?? metric.unit}
                type="monotone"
                dataKey={key}
                name={metric.key}
                stroke={`var(${metric.hue})`}
                strokeWidth={2}
                strokeDasharray={metric.strokeDash ?? undefined}
                dot={false}
                activeDot={{ r: 3, strokeWidth: 0 }}
                // The whole point: a hole in the record stays a hole. Recharts
                // would otherwise bridge it with a straight line, asserting
                // measurements that were never taken.
                connectNulls={false}
                isAnimationActive={reduceMotion !== true}
                animationDuration={700}
                animationEasing="ease-out"
              />
            );
          })}

          {showBrush && (
            <Brush
              dataKey="t"
              height={22}
              travellerWidth={8}
              stroke="var(--border-strong)"
              fill="var(--surface-sunk)"
              tickFormatter={(value: number) =>
                format.dateTime(new Date(value).toISOString(), {
                  month: 'short',
                  day: 'numeric',
                })
              }
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
