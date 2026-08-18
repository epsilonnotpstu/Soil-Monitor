'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { MetricChart } from '@/components/charts/metric-chart';
import { Card } from '@/components/ui/card';
import { liveMetrics } from '@/lib/metrics';
import { buildChartRows, hasAnyValue } from '@/lib/series';
import type { EspReading } from '@/lib/schemas';

/**
 * A chart per sensor, directly under the reading cards.
 *
 * The cards answer "what is it now"; the combined chart further down answers
 * "how do these move against each other". Neither answers "what has this one
 * sensor been doing", which is the question actually asked while looking at a
 * single card — so each sensor gets its own panel here, on its own axis, in its
 * own hue.
 *
 * Sensors that reported nothing in the window are dropped rather than drawn
 * flat. A line at zero for a sensor that never spoke is an invented
 * measurement; the quality panel on the analysis page is where absence is
 * reported as absence.
 *
 * Rows are built here over every live metric rather than shared with the
 * combined chart below. That chart's rows only carry the series the user has
 * toggled on, so reusing them left every untoggled sensor with a panel reading
 * "No readings" beside a card that was plainly showing a reading. The series
 * toggles belong to the combined chart; this section answers for all of them.
 */
export function SensorTrends({ readings }: { readings: readonly EspReading[] }) {
  const t = useTranslations('chart');
  const tMetrics = useTranslations('metrics');

  const reporting = useMemo(
    () => liveMetrics.filter((metric) => hasAnyValue(readings, metric.key)),
    [readings],
  );

  const rows = useMemo(
    () =>
      buildChartRows(
        readings,
        reporting.map((metric) => metric.key),
      ),
    [readings, reporting],
  );

  return (
    <section aria-label={t('perSensorTitle')}>
      <div className="mb-3">
        <h2 className="text-sm font-semibold tracking-wide text-humidity-ink uppercase">
          {t('perSensorTitle')}
        </h2>
        <p className="mt-0.5 text-xs text-text-muted">{t('perSensorNote')}</p>
      </div>

      {reporting.length === 0 ? (
        <Card className="p-4">
          <p className="text-sm text-text-muted">{t('perSensorEmpty')}</p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {reporting.map((metric) => (
            <Card
              key={metric.key}
              className="relative overflow-hidden"
              style={{
                borderColor: `var(${metric.hue}-line)`,
                backgroundImage: `linear-gradient(160deg, color-mix(in srgb, var(${metric.hue}) 9%, var(--surface)), transparent 70%)`,
              }}
            >
              <span
                className="absolute inset-x-0 top-0 h-1.5"
                style={{
                  backgroundImage: `linear-gradient(90deg, var(${metric.hue}), color-mix(in srgb, var(${metric.hue}) 45%, transparent))`,
                }}
                aria-hidden
              />
              <div className="flex items-baseline justify-between gap-2 px-3 pt-4 pb-1">
                <h3
                  className="text-xs font-medium"
                  style={{ color: `var(${metric.hue}-ink)` }}
                >
                  {tMetrics(`${metric.i18nKey}.label`)}
                </h3>
                <span
                  className="numeric rounded-[4px] px-1.5 py-0.5 text-[11px]"
                  style={{
                    backgroundColor: `var(${metric.hue}-tint)`,
                    color: `var(${metric.hue}-ink)`,
                  }}
                >
                  {metric.unit}
                </span>
              </div>
              <div className="px-1 pb-2">
                <MetricChart rows={rows} metricKey={metric.key} />
              </div>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
