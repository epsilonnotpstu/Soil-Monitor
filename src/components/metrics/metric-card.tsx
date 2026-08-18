'use client';

import { motion, useReducedMotion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { Sparkline } from '@/components/charts/sparkline';
import { Card } from '@/components/ui/card';
import { useFormat } from '@/hooks/use-format';
import { ageSeconds, useNow } from '@/hooks/use-now';
import { EM_DASH } from '@/lib/format';
import type { MetricDefinition } from '@/lib/metrics';
import type { ChartRow, MetricSnapshot } from '@/lib/series';
import { cn } from '@/lib/utils';

/**
 * One measurement.
 *
 * The card is bathed in its metric's own hue — a tinted ground, a full-width
 * rule across the top, a coloured label and a coloured value. Seven of these on
 * a screen read as seven distinct instruments rather than seven grey boxes, and
 * the hue is the same one the metric wears in every chart, legend and table in
 * the app, so it is learned once.
 *
 * What the colour never does is imply a verdict. A red card is the temperature
 * sensor, not a warning; alarm states are carried by the status tokens and by
 * words. A card goes grey only when there is genuinely nothing to show —
 * staleness is said in words, in the warn-coloured age beneath the number,
 * because this node runs only while powered and on a hotspot and is therefore
 * stale most of the time. Draining the colour for that would leave the whole
 * dashboard monochrome in its ordinary resting state.
 *
 * Still deliberately not animated as a counting-up number. A card ticking from
 * 0 to 38.2 displays a sequence of values that were never measured; it looks
 * impressive and it is a lie. The number changes instantly and a single flash
 * of the hue fades out behind it, which draws the eye without asserting
 * anything false.
 */
export function MetricCard({
  metric,
  snapshot,
  rows,
  isStale,
  isLoading,
}: {
  metric: MetricDefinition;
  snapshot: MetricSnapshot;
  rows: readonly ChartRow[];
  isStale: boolean;
  isLoading: boolean;
}) {
  const t = useTranslations('metrics');
  const tCard = useTranslations('card');
  const tNotes = useTranslations('notes');
  const format = useFormat();
  const reduceMotion = useReducedMotion();

  const now = useNow();
  const hasValue = snapshot.value !== null;
  /*
   * The registry's `no-signal` is an expectation, not a verdict. If the sensor
   * starts reporting, the card must show the reading rather than keep insisting
   * there is no data — otherwise it would contradict itself, printing a value
   * above the words "no data from this sensor". The disabled treatment is
   * therefore driven by the actual absence of a reading.
   */
  const deadSensor = metric.status === 'no-signal' && !hasValue;
  const age = ageSeconds(now, snapshot.at);

  /* Colour follows the presence of a reading, not its freshness. */
  const coloured = hasValue && !deadSensor;

  return (
    <Card
      className={cn(
        'relative overflow-hidden transition-colors duration-200',
        deadSensor && 'bg-surface-sunk',
      )}
      style={
        coloured
          ? {
              backgroundImage: `linear-gradient(135deg, var(${metric.hue}-tint), color-mix(in srgb, var(${metric.hue}) 4%, var(--surface)))`,
              borderColor: `var(${metric.hue}-line)`,
            }
          : undefined
      }
      aria-disabled={deadSensor || undefined}
    >
      {/* The hue's own rule across the head of the card. */}
      <span
        className="absolute inset-x-0 top-0 h-1.5"
        style={{
          backgroundImage: coloured
            ? `linear-gradient(90deg, var(${metric.hue}), color-mix(in srgb, var(${metric.hue}) 45%, transparent))`
            : 'none',
          backgroundColor: coloured ? undefined : 'var(--border-strong)',
        }}
        aria-hidden
      />
      {/*
        Remounting on value change replays the tint without an effect. Purely a
        cue that something updated; it carries no information of its own.
      */}
      {!reduceMotion && hasValue && (
        <motion.span
          key={`${snapshot.at}-${snapshot.value}`}
          className="pointer-events-none absolute inset-0"
          style={{ backgroundColor: `var(${metric.hue})` }}
          initial={{ opacity: 0.12 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          aria-hidden
        />
      )}

      <div className="relative flex flex-col gap-3 p-4 pt-5">
        <h2
          className="text-sm font-medium"
          style={{
            color: coloured ? `var(${metric.hue}-ink)` : 'var(--text-muted)',
          }}
        >
          {t(`${metric.i18nKey}.label`)}
        </h2>

        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span
                className={cn(
                  'numeric text-2xl leading-none',
                  !coloured && 'text-text-muted',
                )}
                style={
                  coloured ? { color: `var(${metric.hue}-ink)` } : undefined
                }
              >
                {isLoading && !hasValue
                  ? EM_DASH
                  : format.reading(snapshot.value, metric.precision)}
              </span>
              <span
                className="rounded-[4px] px-1.5 py-0.5 text-xs"
                style={
                  coloured
                    ? {
                        backgroundColor: `var(${metric.hue}-tint)`,
                        color: `var(${metric.hue}-ink)`,
                      }
                    : { color: 'var(--text-muted)' }
                }
              >
                {metric.unit}
              </span>
            </div>

            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-text-muted">
              {snapshot.delta !== null && (
                <span className="numeric" title={tCard('change')}>
                  {format.delta(snapshot.delta, metric.precision)}
                </span>
              )}
              {age !== null && (
                <span className={cn(isStale && 'text-warn')}>
                  {format.age(age)}
                </span>
              )}
            </p>
          </div>

          {metric.sparkline && rows.length > 0 && (
            <Sparkline rows={rows} metricKey={metric.key} hue={metric.hue} />
          )}
        </div>

        {deadSensor && (
          <p className="text-xs text-text-muted">{tNotes('noSignal')}</p>
        )}
        {!deadSensor && !hasValue && !isLoading && (
          <p className="text-xs text-text-muted">{tCard('noDataInWindow')}</p>
        )}
        {metric.expectedZeroNote && snapshot.value === 0 && (
          <p className="text-xs text-text-muted">
            {tNotes(metric.expectedZeroNote)}
          </p>
        )}
      </div>
    </Card>
  );
}
