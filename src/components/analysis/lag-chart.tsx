'use client';

import { useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useFormat } from '@/hooks/use-format';
import { peakLag, type LagPoint } from '@/lib/correlation';

/**
 * Soil temperature against air temperature, at hourly lags.
 *
 * Soil lags air because the ground has thermal mass. Finding that lag confirms
 * the DS18B20 is genuinely buried; a peak at zero would suggest the probe is
 * sitting in the sun beside the board and measuring air, which would quietly
 * invalidate every soil temperature figure in the study.
 */
export function LagChart({ points }: { points: readonly LagPoint[] }) {
  const t = useTranslations('analysis');
  const format = useFormat();
  const reduceMotion = useReducedMotion();

  const peak = useMemo(() => peakLag(points), [points]);
  const usable = points.filter((p) => p.r !== null);

  if (usable.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t('lagTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-text-muted">{t('lagNoData')}</p>
        </CardContent>
      </Card>
    );
  }

  const axisTick = {
    fill: 'var(--text-muted)',
    fontSize: 11,
    fontFamily: 'var(--font-mono)',
  } as const;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('lagTitle')}</CardTitle>
        <CardDescription>
          {peak === null
            ? t('lagNoPeak')
            : peak.lagHours === 0
              ? t('lagZero', { r: format.reading(peak.r, 2) })
              : t('lagPeak', {
                  hours: format.number(Math.abs(peak.lagHours)),
                  r: format.reading(peak.r, 2),
                  n: format.number(peak.n),
                })}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div style={{ height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={points as LagPoint[]}
              margin={{ top: 8, right: 16, bottom: 20, left: 0 }}
              accessibilityLayer
            >
              <CartesianGrid vertical={false} stroke="var(--grid)" />
              <XAxis
                dataKey="lagHours"
                type="number"
                domain={['dataMin', 'dataMax']}
                tick={axisTick}
                tickLine={false}
                axisLine={{ stroke: 'var(--border)' }}
                label={{
                  value: t('lagAxis'),
                  position: 'insideBottom',
                  offset: -12,
                  fill: 'var(--text-muted)',
                  fontSize: 11,
                }}
              />
              <YAxis
                domain={[-1, 1]}
                ticks={[-1, -0.5, 0, 0.5, 1]}
                tick={axisTick}
                tickLine={false}
                axisLine={false}
                width={52}
                tickFormatter={(value: number) => format.reading(value, 1)}
              />

              <ReferenceLine y={0} stroke="var(--border-strong)" />
              {peak && (
                <ReferenceLine
                  x={peak.lagHours}
                  stroke="var(--accent)"
                  strokeDasharray="4 3"
                />
              )}

              <Bar
                dataKey="r"
                fill="var(--temperature)"
                isAnimationActive={reduceMotion !== true}
                animationDuration={400}
              />

              <Tooltip
                isAnimationActive={false}
                cursor={{ fill: 'var(--surface-sunk)' }}
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const row = payload[0]?.payload as LagPoint | undefined;
                  if (!row) return null;

                  return (
                    <div className="shadow-popover rounded-[var(--radius-control)] border border-border bg-surface p-2.5 text-xs">
                      <p className="flex justify-between gap-4">
                        <span className="text-text-muted">{t('lagAxis')}</span>
                        <span className="numeric">
                          {format.delta(row.lagHours, 0)} h
                        </span>
                      </p>
                      <p className="flex justify-between gap-4">
                        <span className="text-text-muted">r</span>
                        <span className="numeric">
                          {format.reading(row.r, 3)}
                        </span>
                      </p>
                      <p className="flex justify-between gap-4">
                        <span className="text-text-muted">n</span>
                        <span className="numeric">{format.number(row.n)}</span>
                      </p>
                    </div>
                  );
                }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
