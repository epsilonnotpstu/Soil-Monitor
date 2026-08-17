'use client';

import { useTranslations } from 'next-intl';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useFormat } from '@/hooks/use-format';
import type { ComparisonDefinition } from '@/lib/comparisons';
import type { PairsResponse } from '@/lib/schemas';
import { cn } from '@/lib/utils';

type Pair = PairsResponse['pairs'][number];

/**
 * The pairs behind the charts, with their separation.
 *
 * The gap column is the point of this table. A regression built on pairs taken
 * forty minutes apart can look excellent and mean nothing, and the only way to
 * judge that is to see the separations rather than a summary of them.
 */
export function PairsTable({
  pairs,
  comparison,
  warnSeconds,
}: {
  pairs: readonly Pair[];
  comparison: ComparisonDefinition;
  warnSeconds: number;
}) {
  const t = useTranslations('compare');
  const format = useFormat();

  if (pairs.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('pairsTableTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {/* Wide content scrolls inside its own container, never the page. */}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-text-muted">
                <th scope="col" className="px-4 py-2 font-normal">
                  {t('colTime')}
                </th>
                <th scope="col" className="px-4 py-2 font-normal">
                  {t('colLocation')}
                </th>
                <th scope="col" className="px-4 py-2 text-right font-normal">
                  {t('colReference')}
                </th>
                <th scope="col" className="px-4 py-2 text-right font-normal">
                  {t('colNode')}
                </th>
                <th scope="col" className="px-4 py-2 text-right font-normal">
                  {t('colDifference')}
                </th>
                <th scope="col" className="px-4 py-2 text-right font-normal">
                  {t('colGap')}
                </th>
              </tr>
            </thead>
            <tbody>
              {pairs.map((pair) => {
                const reference = pair.reference[
                  comparison.referenceField
                ] as number;
                const node = pair.node[comparison.nodeField] as number;
                const difference = node - reference;
                const loose = pair.gapSeconds > warnSeconds;

                return (
                  <tr
                    key={pair.reference.id}
                    className="border-b border-border last:border-b-0"
                  >
                    <td className="numeric px-4 py-2 text-xs whitespace-nowrap">
                      {format.dateTime(pair.reference.timestamp)}
                    </td>
                    <td className="px-4 py-2 text-xs">
                      {pair.reference.location}
                    </td>
                    <td className="numeric px-4 py-2 text-right">
                      {format.reading(reference, comparison.precision)}
                    </td>
                    <td className="numeric px-4 py-2 text-right">
                      {format.reading(node, comparison.precision)}
                    </td>
                    <td className="numeric px-4 py-2 text-right">
                      {format.delta(difference, comparison.precision)}
                    </td>
                    <td
                      className={cn(
                        'numeric px-4 py-2 text-right whitespace-nowrap',
                        loose ? 'text-warn' : 'text-text-muted',
                      )}
                      title={loose ? t('gapWarning') : undefined}
                    >
                      {format.duration(pair.gapSeconds)}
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
