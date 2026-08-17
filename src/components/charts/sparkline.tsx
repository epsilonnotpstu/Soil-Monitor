'use client';

import { motion, useReducedMotion } from 'motion/react';
import { useId, useMemo } from 'react';
import type { MetricKey } from '@/lib/metrics';
import { valueDomain, type ChartRow } from '@/lib/series';
import { cn } from '@/lib/utils';

/**
 * A 24-hour trace for a metric card.
 *
 * Hand-drawn SVG rather than a chart library: at this size the only things that
 * matter are the shape and the discontinuities, and a null in the row data must
 * break the path rather than be bridged. Recharts would work but brings a much
 * larger render cost for seven of these on one screen.
 *
 * Purely decorative in the accessibility sense — the number beside it carries
 * the information — so it is hidden from screen readers rather than announced
 * as an unlabelled image.
 */

const WIDTH = 120;
const HEIGHT = 28;
const STROKE = 1.5;

type Segment = string;

function buildSegments(
  rows: readonly ChartRow[],
  metricKey: MetricKey,
): { paths: Segment[]; lastPoint: { x: number; y: number } | null } {
  const values = rows.map((row) => row[metricKey] ?? null);
  const domain = valueDomain(values, 0.15);
  if (!domain || rows.length === 0) return { paths: [], lastPoint: null };

  const first = rows[0];
  const last = rows[rows.length - 1];
  if (!first || !last) return { paths: [], lastPoint: null };

  const tMin = first.t;
  const tMax = last.t;
  const tSpan = tMax - tMin || 1;
  const [vMin, vMax] = domain;
  const vSpan = vMax - vMin || 1;

  const x = (t: number) => ((t - tMin) / tSpan) * WIDTH;
  const y = (v: number) =>
    HEIGHT - STROKE / 2 - ((v - vMin) / vSpan) * (HEIGHT - STROKE);

  const paths: Segment[] = [];
  let current: string[] = [];
  let lastPoint: { x: number; y: number } | null = null;

  for (const row of rows) {
    const value = row[metricKey] ?? null;

    if (value === null) {
      // A hole in the record ends the current stroke. The next reading starts a
      // new one, so the gap stays visibly a gap.
      if (current.length > 1) paths.push(current.join(' '));
      current = [];
      continue;
    }

    const px = x(row.t);
    const py = y(value);
    current.push(
      `${current.length === 0 ? 'M' : 'L'}${px.toFixed(2)},${py.toFixed(2)}`,
    );
    lastPoint = { x: px, y: py };
  }

  if (current.length > 1) paths.push(current.join(' '));

  return { paths, lastPoint };
}

export function Sparkline({
  rows,
  metricKey,
  hue,
  className,
}: {
  rows: readonly ChartRow[];
  metricKey: MetricKey;
  hue: string;
  className?: string;
}) {
  const gradientId = useId();
  const reduceMotion = useReducedMotion();
  const { paths, lastPoint } = useMemo(
    () => buildSegments(rows, metricKey),
    [rows, metricKey],
  );

  if (paths.length === 0) {
    return <div className={cn('h-7 w-30', className)} aria-hidden />;
  }

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      width={WIDTH}
      height={HEIGHT}
      className={cn('overflow-visible', className)}
      aria-hidden
      focusable="false"
      role="presentation"
    >
      <title id={gradientId}>{metricKey}</title>
      {paths.map((d, index) => (
        <motion.path
          key={`${metricKey}-${index}`}
          d={d}
          fill="none"
          stroke={`var(${hue})`}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={reduceMotion ? false : { pathLength: 0, opacity: 0.4 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.7, ease: 'easeOut' }}
        />
      ))}
      {lastPoint && (
        <circle cx={lastPoint.x} cy={lastPoint.y} r={2} fill={`var(${hue})`} />
      )}
    </svg>
  );
}
