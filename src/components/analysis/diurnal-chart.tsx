'use client';

import { useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFormat } from '@/hooks/use-format';
import type { DiurnalBucket } from '@/lib/analysis';
import { getMetric, type MetricKey } from '@/lib/metrics';
import { niceDomain } from '@/lib/series';

/**
 * Mean and interquartile band by hour of day, in field time.
 *
 * The question is whether the node tracks a real daily cycle or drifts. The IQR
 * band matters as much as the mean: a wide band at every hour means the value
 * is not driven by time of day at all.
 *
 * Hours with no coverage break the line rather than being bridged — the node
 * runs when someone is in the field, so overnight hours are often genuinely
 * unobserved and must not be drawn as if they were measured.
 */
export function DiurnalChart({
  buckets,
  metricKey,
  height = 260,
}: {
  buckets: readonly DiurnalBucket[];
  metricKey: MetricKey;
  height?: number;
}) {
  const t = useTranslations('analysis');
  const format = useFormat();
  const reduceMotion = useReducedMotion();
  const metric = getMetric(metricKey);

  const { data, axis, covered } = useMemo(() => {
    const rows = buckets.map((bucket) => ({
      hour: bucket.hour,
      mean: bucket.mean,
      band:
        bucket.p25 !== null && bucket.p75 !== null
          ? ([bucket.p25, bucket.p75] as [number, number])
          : undefined,
      n: bucket.n,
    }));

    const values = buckets.flatMap((b) =>
      [b.p25, b.p75, b.mean].filter((v): v is number => v !== null),
    );

    return {
      data: rows,
      axis:
        values.length > 0
          ? niceDomain(Math.min(...values), Math.max(...values), 4)
          : null,
      covered: buckets.filter((b) => b.n > 0).length,
    };
  }, [buckets]);

  if (covered === 0) {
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
    <div className="flex flex-col gap-2">
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 8, right: 16, bottom: 20, left: 0 }}
            accessibilityLayer
          >
            <CartesianGrid vertical={false} stroke="var(--grid)" />

            <XAxis
              dataKey="hour"
              type="number"
              domain={[0, 23]}
              ticks={[0, 6, 12, 18, 23]}
              tick={axisTick}
              tickLine={false}
              axisLine={{ stroke: 'var(--border)' }}
              tickFormatter={(value: number) =>
                `${String(value).padStart(2, '0')}`
              }
              label={{
                value: t('hourAxis'),
                position: 'insideBottom',
                offset: -12,
                fill: 'var(--text-muted)',
                fontSize: 11,
              }}
            />
            <YAxis
              domain={axis?.domain ?? ['auto', 'auto']}
              ticks={axis?.ticks}
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              width={52}
              tickFormatter={(value: number) =>
                format.reading(value, metric.precision)
              }
            />

            <Area
              dataKey="band"
              stroke="none"
              fill={`var(${metric.hue})`}
              fillOpacity={0.15}
              isAnimationActive={false}
              connectNulls={false}
              activeDot={false}
              legendType="none"
            />

            <Line
              dataKey="mean"
              stroke={`var(${metric.hue})`}
              strokeWidth={2}
              dot={false}
              connectNulls={false}
              isAnimationActive={reduceMotion !== true}
              animationDuration={700}
              animationEasing="ease-out"
              legendType="none"
            />

            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: 'var(--text-muted)', strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const row = payload[0]?.payload as
                  | {
                      hour?: number;
                      mean?: number | null;
                      band?: [number, number];
                      n?: number;
                    }
                  | undefined;
                if (!row || row.mean === null || row.mean === undefined)
                  return null;

                return (
                  <div className="shadow-popover rounded-[var(--radius-control)] border border-border bg-surface p-2.5 text-xs">
                    <p className="numeric mb-1 text-text-muted">
                      {String(row.hour).padStart(2, '0')}:00
                    </p>
                    <p className="flex justify-between gap-4">
                      <span className="text-text-muted">{t('mean')}</span>
                      <span className="numeric">
                        {format.reading(row.mean, metric.precision)}{' '}
                        {metric.unit}
                      </span>
                    </p>
                    {row.band && (
                      <p className="flex justify-between gap-4">
                        <span className="text-text-muted">{t('iqr')}</span>
                        <span className="numeric">
                          {format.reading(row.band[0], metric.precision)} …{' '}
                          {format.reading(row.band[1], metric.precision)}
                        </span>
                      </p>
                    )}
                    <p className="flex justify-between gap-4">
                      <span className="text-text-muted">n</span>
                      <span className="numeric">
                        {format.number(row.n ?? 0)}
                      </span>
                    </p>
                  </div>
                );
              }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {covered < 24 && (
        <p className="text-xs text-warn">
          {t('partialDiurnal', {
            covered: format.number(covered),
            total: format.number(24),
          })}
        </p>
      )}
    </div>
  );
}
