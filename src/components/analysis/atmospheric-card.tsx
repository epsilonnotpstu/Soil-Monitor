'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Segmented, SegmentedItem } from '@/components/ui/segmented';
import { useFormat } from '@/hooks/use-format';
import {
  atmosphericKeys,
  getDerived,
  latestDerived,
  type DerivedKey,
} from '@/lib/derived';
import type { EspReading } from '@/lib/schemas';
import { DerivedChart } from './derived-chart';

/**
 * Dew point, vapour pressure deficit and absolute humidity.
 *
 * All three come from two columns the node already writes, and none of them is
 * measured. The card says so in its subtitle and names the formula under each
 * value, because an examiner asking "where does that number come from?" should
 * get the answer from the screen rather than from the source.
 *
 * No uncertainty band is drawn on any of them. The formulae are accurate to
 * fractions of a degree, but the node's air/RH sensor has no published accuracy
 * figure anywhere in this project, so a band here would describe the arithmetic
 * rather than the measurement — the same reason `instruments.ts` leaves the
 * salinity pen's accuracy blank instead of inventing one.
 */
export function AtmosphericCard({
  readings,
}: {
  readings: readonly EspReading[];
}) {
  const t = useTranslations('analysis');
  const tDerived = useTranslations('derived');
  const format = useFormat();

  const [selected, setSelected] = useState<DerivedKey>('vpd_kpa');

  const latest = useMemo(
    () =>
      atmosphericKeys.map((key) => ({
        key,
        definition: getDerived(key),
        point: latestDerived(readings, key),
      })),
    [readings],
  );

  const anyValue = latest.some((entry) => entry.point !== null);
  const selectedDefinition = getDerived(selected);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('atmosphericTitle')}</CardTitle>
        <CardDescription>{t('atmosphericNote')}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {!anyValue ? (
          <p className="text-sm text-text-muted">{t('atmosphericNoData')}</p>
        ) : (
          <>
            <dl className="grid gap-3 sm:grid-cols-3">
              {latest.map(({ key, definition, point }) => (
                <div
                  key={key}
                  className="rounded-[var(--radius-control)] border border-border p-3"
                >
                  <dt className="text-sm text-text-muted">
                    {tDerived(`${definition.i18nKey}.label`)}
                  </dt>
                  <dd className="numeric mt-1 text-xl">
                    {format.reading(point?.value ?? null, definition.precision)}
                    <span className="ml-1 text-sm text-text-muted">
                      {definition.unit}
                    </span>
                  </dd>
                  {point !== null && (
                    <p className="mt-1 text-xs text-text-muted">
                      {t('atmosphericAt', {
                        time: format.dateTime(point.timestamp),
                      })}
                    </p>
                  )}
                </div>
              ))}
            </dl>

            <Segmented
              type="single"
              value={selected}
              onValueChange={(value) => {
                if ((atmosphericKeys as readonly string[]).includes(value)) {
                  setSelected(value as DerivedKey);
                }
              }}
              className="flex-wrap"
              aria-label={t('atmosphericTitle')}
            >
              {atmosphericKeys.map((key) => (
                <SegmentedItem key={key} value={key}>
                  {tDerived(`${getDerived(key).i18nKey}.label`)}
                </SegmentedItem>
              ))}
            </Segmented>

            <DerivedChart readings={readings} metricKey={selected} />

            <p className="text-xs text-text-muted">
              {tDerived(`${selectedDefinition.i18nKey}.basis`)}
            </p>
          </>
        )}

        <p className="text-xs text-warn">{t('atmosphericCaveat')}</p>
      </CardContent>
    </Card>
  );
}
