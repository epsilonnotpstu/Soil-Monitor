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
import type { DailySummary } from '@/lib/analysis';
import { getMetric, type MetricKey } from '@/lib/metrics';

/**
 * Min, max, mean and count per field-local day.
 *
 * Days with no readings are absent rather than shown as zero. The count column
 * is what makes the rest readable: a mean over three readings is a very
 * different claim from a mean over two thousand, and both appear here.
 */
export function DailySummaryTable({
  summaries,
  metricKey,
}: {
  summaries: readonly DailySummary[];
  metricKey: MetricKey;
}) {
  const t = useTranslations('analysis');
  const tMetrics = useTranslations('metrics');
  const format = useFormat();
  const metric = getMetric(metricKey);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('dailyTitle')}</CardTitle>
        <CardDescription>
          {t('dailyNote', {
            metric: tMetrics(`${metric.i18nKey}.label`),
          })}
        </CardDescription>
      </CardHeader>
      <CardContent className={summaries.length === 0 ? undefined : 'p-0'}>
        {summaries.length === 0 ? (
          <p className="text-sm text-text-muted">{t('noData')}</p>
        ) : (
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface">
                <tr className="border-b border-border text-left text-xs text-text-muted">
                  <th scope="col" className="px-4 py-2 font-normal">
                    {t('colDate')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-normal">
                    {t('colCount')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-normal">
                    {t('colMin')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-normal">
                    {t('colMean')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-normal">
                    {t('colMax')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {summaries.map((row) => (
                  <tr
                    key={row.date}
                    className="border-b border-border last:border-b-0"
                  >
                    <td className="numeric px-4 py-2 text-xs whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="numeric px-4 py-2 text-right text-text-muted">
                      {format.number(row.count)}
                    </td>
                    <td className="numeric px-4 py-2 text-right">
                      {format.reading(row.min, metric.precision)}
                    </td>
                    <td className="numeric px-4 py-2 text-right">
                      {format.reading(row.mean, metric.precision)}
                    </td>
                    <td className="numeric px-4 py-2 text-right">
                      {format.reading(row.max, metric.precision)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
