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
import type { Residual } from '@/lib/calibration';
import { niceDomain } from '@/lib/series';

/**
 * Residuals against raw ADC.
 *
 * This plot earns its place because R² cannot see curvature. A straight line
 * through a genuinely curved relationship still reports an excellent R² while
 * its residuals arch — negative at both ends, positive in the middle. That arch
 * is the signal to switch to a quadratic, and it is visible here and nowhere
 * else in the app.
 *
 * Scattered residuals with no pattern mean the model fits; any structure means
 * it does not.
 */
export function ResidualPlot({
  residuals,
  hue,
  height = 200,
}: {
  residuals: readonly Residual[];
  hue: string;
  height?: number;
}) {
  const t = useTranslations('calibration');
  const format = useFormat();
  const reduceMotion = useReducedMotion();

  const axis = useMemo(() => {
    if (residuals.length === 0) return null;
    const values = residuals.map((r) => r.residual);
    // Symmetric about zero, so a bias in the residuals shows as an off-centre
    // cloud rather than being hidden by an axis that re-centres itself.
    const extent = Math.max(...values.map(Math.abs), 1e-9);
    return niceDomain(-extent, extent, 4);
  }, [residuals]);

  if (residuals.length === 0) return null;

  const axisTick = {
    fill: 'var(--text-muted)',
    fontSize: 11,
    fontFamily: 'var(--font-mono)',
  } as const;

  return (
    <div style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart
          data={residuals as Residual[]}
          margin={{ top: 8, right: 16, bottom: 24, left: 8 }}
          accessibilityLayer
        >
          <CartesianGrid vertical={false} stroke="var(--grid)" />

          <XAxis
            dataKey="rawAdc"
            type="number"
            domain={['dataMin', 'dataMax']}
            tick={axisTick}
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
            tickFormatter={(value: number) => format.reading(value, 0)}
            label={{
              value: t('adcAxis'),
              position: 'insideBottom',
              offset: -16,
              fill: 'var(--text-muted)',
              fontSize: 11,
            }}
          />
          <YAxis
            dataKey="residual"
            type="number"
            domain={axis?.domain ?? ['auto', 'auto']}
            ticks={axis?.ticks}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            width={56}
            tickFormatter={(value: number) => format.reading(value, 1)}
            label={{
              value: t('residualAxis'),
              angle: -90,
              position: 'insideLeft',
              fill: 'var(--text-muted)',
              fontSize: 11,
            }}
          />

          {/* Perfect fit. Distance from this line is the error at that point. */}
          <ReferenceLine y={0} stroke="var(--border-strong)" strokeWidth={1} />

          <Scatter
            dataKey="residual"
            fill={`var(${hue})`}
            isAnimationActive={reduceMotion !== true}
            animationDuration={400}
          />

          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: 'var(--text-muted)', strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const row = payload[0]?.payload as Residual | undefined;
              if (!row) return null;

              return (
                <div className="shadow-popover rounded-[var(--radius-control)] border border-border bg-surface p-2.5 text-xs">
                  <p className="flex justify-between gap-4">
                    <span className="text-text-muted">{t('adcAxis')}</span>
                    <span className="numeric">
                      {format.reading(row.rawAdc, 0)}
                    </span>
                  </p>
                  <p className="flex justify-between gap-4">
                    <span className="text-text-muted">{t('measured')}</span>
                    <span className="numeric">
                      {format.reading(row.observed, 1)} %
                    </span>
                  </p>
                  <p className="flex justify-between gap-4">
                    <span className="text-text-muted">{t('predicted')}</span>
                    <span className="numeric">
                      {format.reading(row.predicted, 1)} %
                    </span>
                  </p>
                  <p className="mt-1 flex justify-between gap-4 border-t border-border pt-1">
                    <span className="text-text-muted">{t('residualAxis')}</span>
                    <span className="numeric">
                      {format.delta(row.residual, 2)} %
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
