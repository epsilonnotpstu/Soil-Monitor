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
import type { QualityStat } from '@/lib/analysis';
import { getMetric } from '@/lib/metrics';
import { cn } from '@/lib/utils';

/**
 * Data quality, per metric.
 *
 * The first thing a supervisor asks and the last thing anyone wants to compute
 * by hand. Missing rate, longest gap and readings-per-day together say whether
 * a statistic elsewhere in this view rests on anything.
 */
export function QualityPanel({ stats }: { stats: readonly QualityStat[] }) {
  const t = useTranslations('analysis');
  const tMetrics = useTranslations('metrics');
  const format = useFormat();

  const maxPerDay = Math.max(
    1,
    ...stats.flatMap((s) => s.perDay.map((d) => d.count)),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('qualityTitle')}</CardTitle>
        <CardDescription>{t('qualityNote')}</CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-text-muted">
                <th scope="col" className="px-4 py-2 font-normal">
                  {t('colMetric')}
                </th>
                <th scope="col" className="px-4 py-2 text-right font-normal">
                  {t('colReadings')}
                </th>
                <th scope="col" className="px-4 py-2 text-right font-normal">
                  {t('colMissing')}
                </th>
                <th scope="col" className="px-4 py-2 text-right font-normal">
                  {t('colLongestGap')}
                </th>
                <th scope="col" className="px-4 py-2 font-normal">
                  {t('colPerDay')}
                </th>
              </tr>
            </thead>
            <tbody>
              {stats.map((stat) => {
                const metric = getMetric(stat.key);
                return (
                  <tr
                    key={stat.key}
                    className={cn(
                      'border-b border-border last:border-b-0',
                      stat.silent && 'bg-surface-sunk',
                    )}
                  >
                    <td className="px-4 py-2">
                      <span className="flex items-center gap-2">
                        <span
                          className="h-3 w-0.5 shrink-0 rounded-full"
                          style={{ backgroundColor: `var(${metric.hue})` }}
                          aria-hidden
                        />
                        {tMetrics(`${metric.i18nKey}.label`)}
                      </span>
                      {stat.silent && (
                        <span className="mt-0.5 block text-xs text-warn">
                          {t('silentSensor')}
                        </span>
                      )}
                    </td>
                    <td className="numeric px-4 py-2 text-right">
                      {format.number(stat.present)}
                    </td>
                    <td
                      className={cn(
                        'numeric px-4 py-2 text-right',
                        (stat.missingRate ?? 0) > 0.2 && 'text-warn',
                      )}
                    >
                      {stat.missingRate === null
                        ? '—'
                        : format.number(stat.missingRate * 100, {
                            maximumFractionDigits: 1,
                          }) + '%'}
                    </td>
                    <td className="numeric px-4 py-2 text-right whitespace-nowrap">
                      {stat.longestGapSeconds === null
                        ? '—'
                        : format.duration(stat.longestGapSeconds)}
                    </td>
                    <td className="px-4 py-2">
                      {/*
                        A bar per day rather than a line: days with no readings
                        are absent entirely, and a line would join across them
                        and imply coverage that does not exist.
                      */}
                      <span className="flex h-6 items-end gap-0.5">
                        {stat.perDay.map((day) => (
                          <span
                            key={day.date}
                            title={`${day.date}: ${day.count}`}
                            className="w-1.5 rounded-[1px]"
                            style={{
                              height: `${Math.max(8, (day.count / maxPerDay) * 100)}%`,
                              backgroundColor: `var(${metric.hue})`,
                              opacity: 0.75,
                            }}
                          />
                        ))}
                        {stat.perDay.length === 0 && (
                          <span className="text-xs text-text-muted">—</span>
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
