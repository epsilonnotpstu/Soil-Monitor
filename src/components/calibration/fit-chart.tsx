'use client';

import { useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFormat } from '@/hooks/use-format';
import type { CalibrationPoint } from '@/lib/calibration';

/**
 * Raw ADC against reference moisture, with the fitted curve.
 *
 * The curve is sampled across the measured ADC range only. A calibration
 * extended past the points it was fitted on is exactly the claim the
 * narrow-range warning exists to prevent, so the chart does not draw one.
 */
const CURVE_SAMPLES = 80;

export function FitChart({
  points,
  predict,
  hue,
  height = 320,
}: {
  points: readonly CalibrationPoint[];
  predict: ((x: number) => number) | null;
  hue: string;
  height?: number;
}) {
  const t = useTranslations('calibration');
  const format = useFormat();
  const reduceMotion = useReducedMotion();

  const { data, xDomain, yDomain } = useMemo(() => {
    if (points.length === 0) {
      return {
        data: [] as { adc: number; moisture?: number; fitted?: number }[],
        xDomain: [0, 1] as [number, number],
        yDomain: [0, 1] as [number, number],
      };
    }

    const adcs = points.map((p) => p.rawAdc);
    const moistures = points.map((p) => p.moisture);
    const adcMin = Math.min(...adcs);
    const adcMax = Math.max(...adcs);
    const adcPad = (adcMax - adcMin || 1) * 0.06;

    const rows: { adc: number; moisture?: number; fitted?: number }[] =
      points.map((p) => ({ adc: p.rawAdc, moisture: p.moisture }));

    if (predict) {
      for (let i = 0; i <= CURVE_SAMPLES; i += 1) {
        const adc = adcMin + ((adcMax - adcMin) * i) / CURVE_SAMPLES;
        rows.push({ adc, fitted: predict(adc) });
      }
    }

    rows.sort((a, b) => a.adc - b.adc);

    const fittedValues = rows
      .map((r) => r.fitted)
      .filter((v): v is number => v !== undefined);
    const allY = [...moistures, ...fittedValues];
    const yMin = Math.min(...allY);
    const yMax = Math.max(...allY);
    const yPad = (yMax - yMin || 1) * 0.1;

    return {
      data: rows,
      xDomain: [adcMin - adcPad, adcMax + adcPad] as [number, number],
      // Moisture cannot be negative, so the axis is not padded below zero.
      yDomain: [Math.max(0, yMin - yPad), yMax + yPad] as [number, number],
    };
  }, [points, predict]);

  if (points.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-[var(--radius-card)] border border-border bg-surface text-sm text-text-muted"
        style={{ height }}
      >
        {t('noPoints')}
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
        <ComposedChart
          data={data}
          margin={{ top: 8, right: 16, bottom: 24, left: 8 }}
          accessibilityLayer
        >
          <CartesianGrid vertical={false} stroke="var(--grid)" />

          <XAxis
            dataKey="adc"
            type="number"
            domain={xDomain}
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
            type="number"
            domain={yDomain}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            width={56}
            tickFormatter={(value: number) => format.reading(value, 1)}
            label={{
              value: t('moistureAxis'),
              angle: -90,
              position: 'insideLeft',
              fill: 'var(--text-muted)',
              fontSize: 11,
            }}
          />

          <Line
            dataKey="fitted"
            stroke={`var(${hue})`}
            strokeWidth={2}
            dot={false}
            activeDot={false}
            connectNulls
            isAnimationActive={reduceMotion !== true}
            animationDuration={700}
            animationEasing="ease-out"
            legendType="none"
          />

          <Scatter
            dataKey="moisture"
            fill="var(--text)"
            isAnimationActive={reduceMotion !== true}
            animationDuration={400}
          />

          <Tooltip
            isAnimationActive={false}
            cursor={{ stroke: 'var(--text-muted)', strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const row = payload[0]?.payload as
                | { adc?: number; moisture?: number; fitted?: number }
                | undefined;
              if (!row || row.moisture === undefined) return null;

              return (
                <div className="shadow-popover rounded-[var(--radius-control)] border border-border bg-surface p-2.5 text-xs">
                  <p className="flex justify-between gap-4">
                    <span className="text-text-muted">{t('adcAxis')}</span>
                    <span className="numeric">
                      {format.reading(row.adc ?? null, 0)}
                    </span>
                  </p>
                  <p className="flex justify-between gap-4">
                    <span className="text-text-muted">{t('measured')}</span>
                    <span className="numeric">
                      {format.reading(row.moisture, 1)} %
                    </span>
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
