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
import type { CorrelationCell } from '@/lib/correlation';
import { getMetric, type MetricKey } from '@/lib/metrics';
import { cn } from '@/lib/utils';

/**
 * Correlation matrix, with n in every cell.
 *
 * The caveat is not decoration. This node samples only while someone is in the
 * field, so any correlation describes those periods rather than conditions in
 * general — and daytime fieldwork is warm, dry and sunny in a way the whole
 * record is not. The n and the coverage line let a reader judge that for
 * themselves instead of taking the coefficient at face value.
 */

/** Below this many pairs a coefficient is shown greyed, as too thin to read. */
const THIN_N = 30;

function cellBackground(r: number | null): string {
  if (r === null) return 'transparent';
  /*
   * A single hue by sign, opacity by strength: a rainbow scale would invent
   * meaning in the middle of the range.
   *
   * Capped at 30%. At 55% the strongest cells reached a saturated blue that
   * dropped the label on top of them to a 2:1 contrast ratio — the number
   * became unreadable exactly where the correlation was most interesting.
   */
  const magnitude = Math.min(1, Math.abs(r));
  const hue = r >= 0 ? 'var(--moisture)' : 'var(--temperature)';
  return `color-mix(in srgb, ${hue} ${Math.round(magnitude * 30)}%, transparent)`;
}

export function CorrelationGrid({
  cells,
  keys,
  coverage,
}: {
  cells: readonly CorrelationCell[];
  keys: readonly MetricKey[];
  coverage: { days: number; hoursOfDay: number; rows: number };
}) {
  const t = useTranslations('analysis');
  const tMetrics = useTranslations('metrics');
  const format = useFormat();

  const lookup = new Map(cells.map((c) => [`${c.a}|${c.b}`, c]));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('correlationTitle')}</CardTitle>
        <CardDescription>
          {t('correlationCaveat', {
            days: format.number(coverage.days),
            hours: format.number(coverage.hoursOfDay),
          })}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-text-muted">
                <th scope="col" className="px-3 py-2 text-left font-normal" />
                {keys.map((key) => (
                  <th
                    key={key}
                    scope="col"
                    className="px-3 py-2 text-right font-normal whitespace-nowrap"
                  >
                    {tMetrics(`${getMetric(key).i18nKey}.label`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {keys.map((rowKey) => (
                <tr
                  key={rowKey}
                  className="border-b border-border last:border-b-0"
                >
                  <th
                    scope="row"
                    className="px-3 py-2 text-left text-xs font-normal whitespace-nowrap text-text-muted"
                  >
                    {tMetrics(`${getMetric(rowKey).i18nKey}.label`)}
                  </th>
                  {keys.map((colKey) => {
                    const cell = lookup.get(`${rowKey}|${colKey}`);
                    const thin = (cell?.n ?? 0) < THIN_N;

                    return (
                      <td
                        key={colKey}
                        className="px-3 py-2 text-right align-middle"
                        style={{
                          backgroundColor: cellBackground(cell?.r ?? null),
                        }}
                        title={
                          cell
                            ? t('cellTitle', { n: format.number(cell.n) })
                            : undefined
                        }
                      >
                        <span
                          className={cn(
                            'numeric block text-text',
                            // Thin cells are marked by style, not by dimming:
                            // low-contrast text on a tinted cell is unreadable.
                            thin && 'italic opacity-70',
                          )}
                        >
                          {cell?.r === null || cell === undefined
                            ? '—'
                            : format.reading(cell.r, 2)}
                        </span>
                        <span className="numeric block text-[10px] text-text opacity-75">
                          n={format.number(cell?.n ?? 0)}
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="px-4 py-3 text-xs text-text-muted">
          {t('correlationThin', { n: format.number(THIN_N) })}
        </p>
      </CardContent>
    </Card>
  );
}
