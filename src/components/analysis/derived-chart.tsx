'use client';

import { useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFormat } from '@/hooks/use-format';
import { derivedSeries, getDerived, type DerivedKey } from '@/lib/derived';
import { CHART_GAP_SECONDS } from '@/lib/freshness';
import type { EspReading } from '@/lib/schemas';
import { niceDomain } from '@/lib/series';

/**
 * One derived quantity over time.
 *
 * Gaps are broken rather than bridged, using the same `CHART_GAP_SECONDS` rule
 * as every other series in the app: a straight line across a six-hour hole
 * asserts values that were never computed, from readings that were never taken.
 *
 * `zeroLine` draws a rule at zero for quantities where the sign is the reading.
 * Soil minus air is the case that matters — the crossing points are the whole
 * story, and they are invisible without it.
 */
export function DerivedChart({
  readings,
  metricKey,
  height = 220,
  zeroLine = false,
}: {
  readings: readonly EspReading[];
  metricKey: DerivedKey;
  height?: number;
  zeroLine?: boolean;
}) {
  const t = useTranslations('analysis');
  const format = useFormat();
  const reduceMotion = useReducedMotion();
  const definition = getDerived(metricKey);

  const { data, axis } = useMemo(() => {
    const points = derivedSeries(readings, metricKey);
    if (points.length === 0) return { data: [], axis: null };

    const gapMs = CHART_GAP_SECONDS * 1000;
    const rows: { t: number; value: number | null }[] = [];
    let previous: number | null = null;

    for (const point of points) {
      const at = Date.parse(point.timestamp);
      if (previous !== null && at - previous > gapMs) {
        rows.push({ t: previous + (at - previous) / 2, value: null });
      }
      rows.push({ t: at, value: point.value });
      previous = at;
    }

    const values = points.map((p) => p.value);
    let min = Math.min(...values);
    let max = Math.max(...values);

    // A floor keeps an auto-padded axis from printing ticks below a value the
    // quantity cannot take — a VPD axis reaching -0.2 kPa, for instance.
    if (definition.floor !== null) min = Math.max(min, definition.floor);
    // Zero has to be on the axis for the zero rule to mean anything.
    if (zeroLine) {
      min = Math.min(min, 0);
      max = Math.max(max, 0);
    }

    return { data: rows, axis: niceDomain(min, max, 4) };
  }, [readings, metricKey, definition.floor, zeroLine]);

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-[var(--radius-card)] border border-border bg-surface text-sm text-text-muted"
        style={{ height }}
      >
        {t('noData')}
      </div>
    );
  }

  const axisTick = {
    fill: 'var(--text-muted)',
    fontSize: 11,
    fontFamily: 'var(--font-mono)',
  } as const;

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 8, right: 16, bottom: 4, left: 0 }}
          accessibilityLayer
        >
          <CartesianGrid vertical={false} stroke="var(--grid)" />

          <XAxis
            dataKey="t"
            type="number"
            scale="time"
            domain={['dataMin', 'dataMax']}
            tick={axisTick}
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
            tickFormatter={(value: number) =>
              format.dateTime(new Date(value).toISOString(), {
                hour: '2-digit',
                minute: '2-digit',
              })
            }
            minTickGap={48}
          />
          <YAxis
            domain={axis?.domain ?? ['auto', 'auto']}
            ticks={axis?.ticks}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            width={56}
            tickFormatter={(value: number) =>
              format.reading(value, definition.precision)
            }
          />

          {zeroLine && (
            <ReferenceLine y={0} stroke="var(--border-strong)" strokeWidth={1} />
          )}

          <Line
            dataKey="value"
            stroke={`var(${definition.hue})`}
            strokeWidth={2}
            {...(definition.strokeDash === null
              ? {}
              : { strokeDasharray: definition.strokeDash })}
            dot={false}
            connectNulls={false}
            isAnimationActive={reduceMotion !== true}
            animationDuration={700}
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
                <div className="shadow-popover rounded-[var(--radius-control)] border border-border bg-surface p-2.5 text-xs">
                  <p className="numeric mb-1 text-text-muted">
                    {format.dateTime(
                      row.t === undefined
                        ? null
                        : new Date(row.t).toISOString(),
                    )}
                  </p>
                  <p className="numeric">
                    {format.reading(row.value, definition.precision)}{' '}
                    {definition.unit}
                  </p>
                </div>
              );
            }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
