'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useFormat } from '@/hooks/use-format';
import { derivedSeries, getDerived } from '@/lib/derived';
import type { EspReading } from '@/lib/schemas';
import { mean } from '@/lib/stats';
import { DerivedChart } from './derived-chart';

/**
 * Soil temperature minus air temperature.
 *
 * A definitional subtraction with no coefficient behind it, which is exactly
 * why it is worth showing: it is the one derived quantity here that carries no
 * assumption at all. It also answers the same question as the cross-correlation
 * lag chart from a different direction — buried soil runs cooler than air by
 * day and warmer by night, so the trace should cross zero twice a day. One that
 * hugs zero says the probe is lying on the surface, and a moisture calibration
 * built on a surface probe is measuring the wrong thing.
 */
export function SoilAirDeltaCard({
  readings,
}: {
  readings: readonly EspReading[];
}) {
  const t = useTranslations('analysis');
  const tDerived = useTranslations('derived');
  const format = useFormat();

  const definition = getDerived('soil_air_delta_c');

  const summary = useMemo(() => {
    const points = derivedSeries(readings, 'soil_air_delta_c');
    if (points.length === 0) return null;

    const values = points.map((p) => p.value);
    return {
      n: points.length,
      mean: mean(values),
      min: Math.min(...values),
      max: Math.max(...values),
    };
  }, [readings]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('deltaTitle')}</CardTitle>
        <CardDescription>{t('deltaNote')}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {summary === null ? (
          <p className="text-sm text-text-muted">{t('deltaNoData')}</p>
        ) : (
          <>
            <p className="numeric text-sm text-text-muted">
              {t('deltaSummary', {
                mean: format.reading(summary.mean, definition.precision),
                min: format.reading(summary.min, definition.precision),
                max: format.reading(summary.max, definition.precision),
                n: format.number(summary.n),
              })}
            </p>

            <DerivedChart
              readings={readings}
              metricKey="soil_air_delta_c"
              zeroLine
            />

            <p className="text-xs text-text-muted">
              {tDerived(`${definition.i18nKey}.basis`)}
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
