'use client';

import { useTranslations } from 'next-intl';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Skeleton } from '@/components/ui/skeleton';
import { useFormat } from '@/hooks/use-format';
import { useCalibrationRuns } from '@/hooks/use-calibration';
import type { CalibrationRun } from '@/lib/schemas';
import { cn } from '@/lib/utils';

/**
 * Saved fits, newest first.
 *
 * Selecting two shows them side by side. The question this answers is the one
 * an examiner asks: which constants were in the firmware when this dataset was
 * collected, and why were they replaced.
 */
export function RunHistory({
  selected,
  onToggleSelect,
}: {
  selected: readonly string[];
  onToggleSelect: (id: string) => void;
}) {
  const t = useTranslations('calibration');
  const format = useFormat();
  const runs = useCalibrationRuns();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('historyTitle')}</CardTitle>
      </CardHeader>
      <CardContent className={runs.isError ? undefined : 'p-0'}>
        {runs.isPending && (
          <div className="flex flex-col gap-2 p-4">
            <Skeleton className="h-4 w-56" />
            <Skeleton className="h-4 w-40" />
          </div>
        )}

        {runs.isError && (
          <ErrorState error={runs.error} onRetry={() => void runs.refetch()} />
        )}

        {runs.data && runs.data.rows.length === 0 && (
          <p className="p-4 text-sm text-text-muted">{t('historyEmpty')}</p>
        )}

        {runs.data && runs.data.rows.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-text-muted">
                  <th scope="col" className="px-4 py-2 font-normal">
                    {t('colCompare')}
                  </th>
                  <th scope="col" className="px-4 py-2 font-normal">
                    {t('colName')}
                  </th>
                  <th scope="col" className="px-4 py-2 font-normal">
                    {t('colCreated')}
                  </th>
                  <th scope="col" className="px-4 py-2 font-normal">
                    {t('colModel')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-normal">
                    n
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-normal">
                    R²
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-normal">
                    RMSE
                  </th>
                  <th scope="col" className="px-4 py-2 text-right font-normal">
                    {t('colRange')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {runs.data.rows.map((run: CalibrationRun) => {
                  const isSelected = selected.includes(run.id);
                  const narrow =
                    run.range_covered !== null && run.range_covered < 15;

                  return (
                    <tr
                      key={run.id}
                      className={cn(
                        'border-b border-border last:border-b-0',
                        isSelected && 'bg-accent-soft',
                      )}
                    >
                      <td className="px-4 py-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => onToggleSelect(run.id)}
                          aria-label={t('compareRun', {
                            name: run.name ?? run.id,
                          })}
                          className="size-4 accent-[var(--accent)]"
                        />
                      </td>
                      <td className="px-4 py-2">{run.name ?? '—'}</td>
                      <td className="numeric px-4 py-2 text-xs whitespace-nowrap">
                        {format.dateTime(run.created)}
                      </td>
                      <td className="px-4 py-2 text-xs">{run.model ?? '—'}</td>
                      <td className="numeric px-4 py-2 text-right">
                        {format.reading(run.n, 0)}
                      </td>
                      <td className="numeric px-4 py-2 text-right">
                        {format.reading(run.r2, 4)}
                      </td>
                      <td className="numeric px-4 py-2 text-right">
                        {format.reading(run.rmse, 3)}
                      </td>
                      <td
                        className={cn(
                          'numeric px-4 py-2 text-right',
                          narrow && 'text-warn',
                        )}
                        title={narrow ? t('narrowRangeShort') : undefined}
                      >
                        {format.reading(run.range_covered, 1)}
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
