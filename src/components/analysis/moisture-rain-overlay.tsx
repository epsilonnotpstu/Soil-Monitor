'use client';

import { useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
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
import { CHART_GAP_SECONDS } from '@/lib/freshness';
import type { EspReading } from '@/lib/schemas';
import { buildChartRows, niceDomain } from '@/lib/series';
import { withTimestamps } from '@/lib/series';

/**
 * Soil moisture with wet periods shaded behind it.
 *
 * The most useful chart for explaining a calibration outlier: a moisture spike
 * during a wet band is context, not error. Without the rain state behind it, the
 * same spike looks like a sensor fault and might get excluded from a fit that
 * should have kept it.
 *
 * Bands come from the node's own `rain_state` column, which is categorical, so
 * it is drawn as a background region rather than plotted on an axis — averaging
 * "Dry" and "Wet" would be meaningless.
 */
export function MoistureRainOverlay({
  readings,
}: {
  readings: readonly EspReading[];
}) {
  const t = useTranslations('analysis');
  const format = useFormat();
  const reduceMotion = useReducedMotion();

  const { rows, bands, axis } = useMemo(() => {
    const chartRows = buildChartRows(readings, ['moisture']);

    // Contiguous runs of non-dry readings become one shaded band each.
    const timed = withTimestamps(readings).sort(
      (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp),
    );

    const wetBands: { from: number; to: number; state: string }[] = [];
    let open: { from: number; to: number; state: string } | null = null;

    for (const reading of timed) {
      const at = Date.parse(reading.timestamp);
      const state = reading.rain_state;
      const wet = state === 'Damp' || state === 'Wet';

      if (wet && state !== null) {
        if (
          open &&
          at - open.to <= CHART_GAP_SECONDS * 1000 &&
          open.state === state
        ) {
          open.to = at;
        } else {
          if (open) wetBands.push(open);
          open = { from: at, to: at, state };
        }
      } else if (open) {
        wetBands.push(open);
        open = null;
      }
    }
    if (open) wetBands.push(open);

    const values = chartRows
      .map((r) => r.moisture)
      .filter((v): v is number => v !== null && v !== undefined);

    return {
      rows: chartRows,
      bands: wetBands,
      axis:
        values.length > 0
          ? niceDomain(Math.min(...values), Math.max(...values), 4)
          : null,
    };
  }, [readings]);

  const axisTick = {
    fill: 'var(--text-muted)',
    fontSize: 11,
    fontFamily: 'var(--font-mono)',
  } as const;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('overlayTitle')}</CardTitle>
        <CardDescription>
          {bands.length === 0 ? t('overlayAllDry') : t('overlayNote')}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-text-muted">{t('noData')}</p>
        ) : (
          <div style={{ height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={rows}
                margin={{ top: 8, right: 16, bottom: 20, left: 0 }}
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
                  minTickGap={48}
                  tickFormatter={(value: number) =>
                    format.dateTime(new Date(value).toISOString(), {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    })
                  }
                />
                <YAxis
                  domain={axis?.domain ?? ['auto', 'auto']}
                  ticks={axis?.ticks}
                  tick={axisTick}
                  tickLine={false}
                  axisLine={false}
                  width={52}
                  tickFormatter={(value: number) => format.reading(value, 1)}
                />

                {bands.map((band) => (
                  <ReferenceArea
                    key={`${band.from}-${band.state}`}
                    x1={band.from}
                    x2={band.to}
                    fill="var(--rain)"
                    fillOpacity={band.state === 'Wet' ? 0.18 : 0.09}
                    stroke="none"
                  />
                ))}

                <Line
                  dataKey="moisture"
                  stroke="var(--moisture)"
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                  isAnimationActive={reduceMotion !== true}
                  animationDuration={700}
                  animationEasing="ease-out"
                />

                <Tooltip
                  isAnimationActive={false}
                  cursor={{
                    stroke: 'var(--text-muted)',
                    strokeDasharray: '3 3',
                  }}
                  content={({ active, payload, label }) => {
                    if (!active || !payload || payload.length === 0)
                      return null;
                    const value = payload[0]?.value;
                    if (typeof value !== 'number') return null;

                    return (
                      <div className="shadow-popover rounded-[var(--radius-control)] border border-border bg-surface p-2.5 text-xs">
                        <p className="numeric mb-1 text-text-muted">
                          {format.dateTime(
                            typeof label === 'number'
                              ? new Date(label).toISOString()
                              : null,
                          )}
                        </p>
                        <p className="numeric">{format.reading(value, 1)} %</p>
                      </div>
                    );
                  }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-text-muted">
          <span className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-4 rounded-[2px]"
              style={{ backgroundColor: 'var(--rain)', opacity: 0.09 }}
              aria-hidden
            />
            {t('legendDamp')}
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-4 rounded-[2px]"
              style={{ backgroundColor: 'var(--rain)', opacity: 0.18 }}
              aria-hidden
            />
            {t('legendWet')}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
