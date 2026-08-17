'use client';

import { useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFormat } from '@/hooks/use-format';
import { blandAltman, type PairedSample } from '@/lib/stats';

/**
 * Bland–Altman agreement plot.
 *
 * Mean of the two methods on X, their difference on Y, with the mean bias and
 * limits of agreement at ±1.96 SD. This answers the question correlation cannot:
 * a node reading exactly 10% high correlates almost perfectly with the reference
 * while agreeing with it not at all.
 *
 * It is also the plot an examiner will look for, so the limits are labelled with
 * their values rather than left to be read off the axis.
 */
export function BlandAltmanChart({
  samples,
  unit,
  hue,
  height = 340,
  onPointClick,
}: {
  samples: readonly PairedSample[];
  unit: string;
  hue: string;
  height?: number;
  onPointClick?: (id: string) => void;
}) {
  const t = useTranslations('compare');
  const format = useFormat();
  const reduceMotion = useReducedMotion();

  const agreement = useMemo(() => blandAltman(samples), [samples]);

  /**
   * The Y domain must contain the limits of agreement, not just the points.
   *
   * With an auto domain Recharts scales to the scatter alone, and the ±1.96 SD
   * lines — the entire reason this plot exists — get drawn outside the visible
   * area whenever every difference happens to fall inside them, which is the
   * normal case for well-agreeing methods.
   */
  const yDomain = useMemo((): [number, number] | undefined => {
    if (!agreement) return undefined;

    const candidates = [
      ...agreement.points.map((p) => p.difference),
      agreement.upperLoA,
      agreement.lowerLoA,
      0,
    ];
    const min = Math.min(...candidates);
    const max = Math.max(...candidates);
    const pad = (max - min || 1) * 0.12;
    return [min - pad, max + pad];
  }, [agreement]);

  if (!agreement) {
    return (
      <div
        className="flex items-center justify-center rounded-[var(--radius-card)] border border-border bg-surface p-4 text-center text-sm text-text-muted"
        style={{ height }}
      >
        {t('needTwoPairs')}
      </div>
    );
  }

  const axisTick = {
    fill: 'var(--text-muted)',
    fontSize: 11,
    fontFamily: 'var(--font-mono)',
  } as const;

  const labelStyle = {
    fill: 'var(--text-muted)',
    fontSize: 10,
    fontFamily: 'var(--font-mono)',
  } as const;

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart
          data={agreement.points}
          // Right margin holds the three line labels ("+1.96 SD 3.332"), which
          // were clipped at 56.
          margin={{ top: 8, right: 108, bottom: 24, left: 8 }}
          accessibilityLayer
        >
          <CartesianGrid vertical={false} stroke="var(--grid)" />

          <XAxis
            dataKey="mean"
            type="number"
            domain={['dataMin', 'dataMax']}
            tick={axisTick}
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
            label={{
              value: `${t('meanAxis')} (${unit})`,
              position: 'insideBottom',
              offset: -16,
              fill: 'var(--text-muted)',
              fontSize: 11,
            }}
          />
          <YAxis
            dataKey="difference"
            type="number"
            domain={yDomain ?? ['auto', 'auto']}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            // Without an explicit formatter Recharts renders full float
            // precision here ("0.12196494"), which overflows the axis and gets
            // clipped to "12196494" — a different, wrong number on screen.
            tickFormatter={(value: number) => format.reading(value, 2)}
            width={64}
            label={{
              value: `${t('differenceAxis')} (${unit})`,
              angle: -90,
              position: 'insideLeft',
              fill: 'var(--text-muted)',
              fontSize: 11,
            }}
          />

          {/* Zero difference: perfect agreement. */}
          <ReferenceLine y={0} stroke="var(--border-strong)" strokeWidth={1} />

          <ReferenceLine
            y={agreement.bias}
            stroke={`var(${hue})`}
            strokeWidth={1.5}
            label={{
              value: `${t('bias')} ${format.reading(agreement.bias, 2)}`,
              position: 'right',
              ...labelStyle,
            }}
          />

          <ReferenceLine
            y={agreement.upperLoA}
            stroke="var(--warn)"
            strokeWidth={1}
            strokeDasharray="5 4"
            label={{
              value: `+1.96 SD ${format.reading(agreement.upperLoA, 2)}`,
              position: 'right',
              ...labelStyle,
            }}
          />
          <ReferenceLine
            y={agreement.lowerLoA}
            stroke="var(--warn)"
            strokeWidth={1}
            strokeDasharray="5 4"
            label={{
              value: `-1.96 SD ${format.reading(agreement.lowerLoA, 2)}`,
              position: 'right',
              ...labelStyle,
            }}
          />

          <Scatter
            dataKey="difference"
            fill={`var(${hue})`}
            isAnimationActive={reduceMotion !== true}
            animationDuration={400}
            animationEasing="ease-out"
            onClick={(entry: unknown) => {
              const id = (entry as { payload?: { id?: string } })?.payload?.id;
              if (id && onPointClick) onPointClick(id);
            }}
            style={onPointClick ? { cursor: 'pointer' } : undefined}
          />

          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: 'var(--text-muted)', strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const row = payload[0]?.payload as
                { mean?: number; difference?: number } | undefined;
              if (!row) return null;

              return (
                <div className="shadow-popover rounded-[var(--radius-control)] border border-border bg-surface p-2.5 text-xs">
                  <p className="flex justify-between gap-4">
                    <span className="text-text-muted">{t('meanAxis')}</span>
                    <span className="numeric">
                      {format.reading(row.mean ?? null, 2)} {unit}
                    </span>
                  </p>
                  <p className="flex justify-between gap-4">
                    <span className="text-text-muted">
                      {t('differenceAxis')}
                    </span>
                    <span className="numeric">
                      {format.delta(row.difference ?? null, 2)} {unit}
                    </span>
                  </p>
                </div>
              );
            }}
          />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
