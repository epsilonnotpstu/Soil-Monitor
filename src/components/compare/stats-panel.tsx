'use client';

import { useTranslations } from 'next-intl';
import { useFormat } from '@/hooks/use-format';
import { EM_DASH } from '@/lib/format';
import type { ComparisonSummary } from '@/lib/stats';
import { cn } from '@/lib/utils';

/**
 * The statistics panel.
 *
 * Every figure carries its unit, because a bias of "2" means nothing without
 * knowing whether it is percentage points or ppm. Nothing here is computed
 * inline — all of it comes from the tested `lib/stats` module.
 *
 * `n` sits first and is never hidden. Every other number on this panel is
 * conditional on it, and a glowing R² computed from four points is the most
 * flattering wrong answer this app could produce.
 */
export function StatsPanel({
  summary,
  unit,
  className,
}: {
  summary: ComparisonSummary;
  unit: string;
  className?: string;
}) {
  const t = useTranslations('stats');
  const format = useFormat();

  const value = (
    input: number | null,
    precision: number,
    suffix?: string,
  ): string => {
    if (input === null) return EM_DASH;
    return suffix
      ? `${format.reading(input, precision)} ${suffix}`
      : format.reading(input, precision);
  };

  const rows: {
    key: string;
    label: string;
    display: string;
    hint?: string;
  }[] = [
    { key: 'n', label: t('n'), display: format.number(summary.n) },
    { key: 'r', label: t('pearsonR'), display: value(summary.pearsonR, 4) },
    { key: 'r2', label: t('r2'), display: value(summary.r2, 4) },
    {
      key: 'slope',
      label: t('slope'),
      display: value(summary.slope, 4),
      hint: t('slopeHint'),
    },
    {
      key: 'intercept',
      label: t('intercept'),
      display: value(summary.intercept, 3, unit),
    },
    { key: 'rmse', label: t('rmse'), display: value(summary.rmse, 3, unit) },
    { key: 'mae', label: t('mae'), display: value(summary.mae, 3, unit) },
    {
      key: 'bias',
      label: t('bias'),
      display:
        summary.bias === null
          ? EM_DASH
          : `${format.delta(summary.bias, 3)} ${unit}`,
      hint: t('biasHint'),
    },
    {
      key: 'sd',
      label: t('sdDifference'),
      display: value(summary.sdDifference, 3, unit),
    },
    {
      key: 'loa',
      label: t('loa'),
      display:
        summary.lowerLoA === null || summary.upperLoA === null
          ? EM_DASH
          : `${format.reading(summary.lowerLoA, 3)} … ${format.reading(summary.upperLoA, 3)} ${unit}`,
      hint: t('loaHint'),
    },
    {
      key: 'range',
      label: t('range'),
      display:
        summary.range === null
          ? EM_DASH
          : `${format.reading(summary.range.min, 1)} … ${format.reading(summary.range.max, 1)} ${unit}`,
      hint: t('rangeHint'),
    },
  ];

  return (
    <dl className={cn('flex flex-col', className)}>
      {rows.map((row, index) => (
        <div
          key={row.key}
          className={cn(
            'flex items-baseline justify-between gap-4 py-2',
            index > 0 && 'border-t border-border',
          )}
        >
          <dt className="min-w-0 text-sm text-text-muted">
            {row.label}
            {row.hint && (
              <span className="mt-0.5 block text-xs text-text-muted/70">
                {row.hint}
              </span>
            )}
          </dt>
          <dd className="numeric shrink-0 text-sm text-text">{row.display}</dd>
        </div>
      ))}
    </dl>
  );
}
