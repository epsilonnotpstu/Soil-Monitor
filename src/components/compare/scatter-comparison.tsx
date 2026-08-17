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
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFormat } from '@/hooks/use-format';
import { comparisonFitPoints, linearFit, type PairedSample } from '@/lib/stats';

/**
 * Node against reference, with the identity line and the reference's own
 * uncertainty band.
 *
 * X is the reference meter and Y is the node, which is the conventional
 * orientation for a method comparison. The shaded band is the region within
 * ±3.0 pp of the identity line — the PMS-714's own accuracy. A point inside it
 * is indistinguishable from perfect agreement given what the reference itself
 * can resolve, so the band is the honest floor on any claim about the node.
 *
 * The fitted line is drawn only across the range actually measured. Extending a
 * regression past the data would suggest it predicts something it has never been
 * tested against.
 *
 * `linearFit` regresses node on reference, which is the same direction as these
 * axes. That correspondence is load-bearing: fitting one way and plotting the
 * other produces a line that looks entirely reasonable and is wrong.
 */
export function ScatterComparison({
  samples,
  uncertainty,
  unit,
  hue,
  precision,
  height = 340,
  onPointClick,
}: {
  samples: readonly PairedSample[];
  /** Half-width of the reference accuracy band, in the metric's unit. */
  uncertainty: number | null;
  unit: string;
  hue: string;
  precision: number;
  height?: number;
  onPointClick?: (id: string) => void;
}) {
  const t = useTranslations('compare');
  const format = useFormat();
  const reduceMotion = useReducedMotion();

  // Mapped through the named helper, so the fitted direction and the axes
  // below cannot drift apart.
  const fit = useMemo(() => linearFit(comparisonFitPoints(samples)), [samples]);

  const { data, domain } = useMemo(() => {
    if (samples.length === 0) {
      return { data: [], domain: [0, 1] as [number, number] };
    }

    const values = samples.flatMap((s) => [s.reference, s.node]);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = (max - min || 1) * 0.1;
    const lo = min - pad;
    const hi = max + pad;

    type Row = {
      reference: number;
      node?: number;
      identity: number;
      band?: [number, number];
      fitted?: number;
      id?: string;
    };

    const edge = (reference: number): Row => ({
      reference,
      identity: reference,
      ...(uncertainty === null
        ? {}
        : {
            band: [reference - uncertainty, reference + uncertainty] as [
              number,
              number,
            ],
          }),
      ...(fit ? { fitted: fit.predict(reference) } : {}),
    });

    const rows: Row[] = [
      edge(lo),
      ...samples.map((s) => ({
        ...edge(s.reference),
        node: s.node,
        ...(s.id === undefined ? {} : { id: s.id }),
      })),
      edge(hi),
    ].sort((a, b) => a.reference - b.reference);

    return { data: rows, domain: [lo, hi] as [number, number] };
  }, [samples, uncertainty, fit]);

  if (samples.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-[var(--radius-card)] border border-border bg-surface text-sm text-text-muted"
        style={{ height }}
      >
        {t('noPairs')}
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
            dataKey="reference"
            type="number"
            domain={domain}
            tick={axisTick}
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
            tickFormatter={(value: number) => format.reading(value, precision)}
            label={{
              value: `${t('referenceAxis')} (${unit})`,
              position: 'insideBottom',
              offset: -16,
              fill: 'var(--text-muted)',
              fontSize: 11,
            }}
          />
          <YAxis
            type="number"
            domain={domain}
            tick={axisTick}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => format.reading(value, precision)}
            width={64}
            label={{
              value: `${t('nodeAxis')} (${unit})`,
              angle: -90,
              position: 'insideLeft',
              fill: 'var(--text-muted)',
              fontSize: 11,
            }}
          />

          {/*
            The one filled area in the app. It means something: everything inside
            it agrees with the reference to within the reference's own accuracy.
          */}
          {uncertainty !== null && (
            <Area
              dataKey="band"
              stroke="none"
              fill="var(--band)"
              isAnimationActive={false}
              activeDot={false}
              legendType="none"
            />
          )}

          {/* 1:1 identity — where a perfect node would sit. */}
          <Line
            dataKey="identity"
            stroke="var(--text-muted)"
            strokeWidth={1}
            strokeDasharray="4 4"
            dot={false}
            activeDot={false}
            isAnimationActive={false}
            legendType="none"
          />

          {fit && (
            <Line
              dataKey="fitted"
              stroke={`var(${hue})`}
              strokeWidth={2}
              dot={false}
              activeDot={false}
              isAnimationActive={reduceMotion !== true}
              animationDuration={700}
              animationEasing="ease-out"
              legendType="none"
            />
          )}

          <Scatter
            dataKey="node"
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
                { reference?: number; node?: number } | undefined;
              if (!row || row.node === undefined) return null;

              const difference = row.node - (row.reference ?? 0);

              return (
                <div className="shadow-popover rounded-[var(--radius-control)] border border-border bg-surface p-2.5 text-xs">
                  <p className="flex justify-between gap-4">
                    <span className="text-text-muted">
                      {t('referenceAxis')}
                    </span>
                    <span className="numeric">
                      {format.reading(row.reference ?? null, precision)} {unit}
                    </span>
                  </p>
                  <p className="flex justify-between gap-4">
                    <span className="text-text-muted">{t('nodeAxis')}</span>
                    <span className="numeric">
                      {format.reading(row.node, precision)} {unit}
                    </span>
                  </p>
                  <p className="mt-1 flex justify-between gap-4 border-t border-border pt-1">
                    <span className="text-text-muted">{t('difference')}</span>
                    <span className="numeric">
                      {format.delta(difference, precision)} {unit}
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
