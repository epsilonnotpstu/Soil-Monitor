'use client';

import { useTranslations } from 'next-intl';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useFormat } from '@/hooks/use-format';
import type { Outlier } from '@/lib/analysis';
import { getMetric } from '@/lib/metrics';

/**
 * Points sitting far from their local neighbourhood.
 *
 * Flagged, never deleted, and deliberately not called errors. A moisture spike
 * during a wet period is context, not a fault, and nothing here can tell the
 * difference — the student can. The list exists so an unexpected value gets
 * looked at, not so it gets removed.
 */
export function OutlierReview({
  outliers,
  scanned,
}: {
  outliers: readonly Outlier[];
  scanned: number;
}) {
  const t = useTranslations('analysis');
  const tMetrics = useTranslations('metrics');
  const format = useFormat();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('outlierTitle')}</CardTitle>
        <CardDescription>{t('outlierNote')}</CardDescription>
      </CardHeader>
      <CardContent className={outliers.length === 0 ? undefined : 'p-0'}>
        {outliers.length === 0 ? (
          <p className="text-sm text-text-muted">
            {t('outlierNone', { scanned: format.number(scanned) })}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-text-muted">
                  <th scope="col" className="px-4 py-2 font-normal">
                    {t('colTime')}
                  </th>
                  <th scope="col" className="px-4 py-2 font-normal">
                    {t('colMetric')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-normal">
                    {t('colValue')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-normal">
                    {t('colLocalMedian')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-normal">
                    {t('colDeviation')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-normal">
                    {t('colRow')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {outliers.map((outlier) => {
                  const metric = getMetric(outlier.key);
                  return (
                    <tr
                      key={`${outlier.key}-${outlier.id}`}
                      className="border-b border-border last:border-b-0"
                    >
                      <td className="numeric px-4 py-2 text-xs whitespace-nowrap">
                        {format.dateTime(outlier.timestamp)}
                      </td>
                      <td className="px-4 py-2">
                        <span className="flex items-center gap-2">
                          <span
                            className="h-3 w-0.5 shrink-0 rounded-full"
                            style={{ backgroundColor: `var(${metric.hue})` }}
                            aria-hidden
                          />
                          {tMetrics(`${metric.i18nKey}.label`)}
                        </span>
                      </td>
                      <td className="numeric px-4 py-2 text-right">
                        {format.reading(outlier.value, metric.precision)}
                      </td>
                      <td className="numeric px-4 py-2 text-right text-text-muted">
                        {format.reading(outlier.localMedian, metric.precision)}
                      </td>
                      <td className="numeric px-4 py-2 text-right">
                        {format.reading(outlier.deviation, 1)}σ
                      </td>
                      {/*
                        The sheet row number, so the record can be found and
                        judged in the source rather than only here.
                      */}
                      <td className="numeric px-4 py-2 text-right text-text-muted">
                        {outlier.id}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
