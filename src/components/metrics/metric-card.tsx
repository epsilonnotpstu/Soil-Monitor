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
 * Deliberately not animated as a counting-up number. A card ticking from 0 to
 * 38.2 displays a sequence of values that were never measured; it looks
 * impressive and it is a lie. The number changes instantly and a single tint in
 * the metric's own hue fades out behind it, which is enough to draw the eye
 * without asserting anything false.
 *
 * No icon either — the label is the label, and an icon only crowds the number.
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

  return (
    <Card
      className={cn(
        'relative overflow-hidden',
        deadSensor && 'bg-surface-sunk',
      )}
      aria-disabled={deadSensor || undefined}
    >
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

      <div className="relative flex flex-col gap-3 p-4">
        <div className="flex items-center gap-2">
          <span
            className="h-3 w-0.5 shrink-0 rounded-full"
            style={{ backgroundColor: `var(${metric.hue})` }}
            aria-hidden
          />
          <h3 className="text-sm text-text-muted">
            {t(`${metric.i18nKey}.label`)}
          </h3>
        </div>

        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span
                className={cn(
                  'numeric text-2xl leading-none',
                  !hasValue && 'text-text-muted/50',
                  isStale && hasValue && 'text-text-muted',
                )}
              >
                {isLoading && !hasValue
                  ? EM_DASH
                  : format.reading(snapshot.value, metric.precision)}
              </span>
              <span className="text-sm text-text-muted">{metric.unit}</span>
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
