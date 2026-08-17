'use client';

import { useTranslations } from 'next-intl';
import { getMetric, type MetricKey } from '@/lib/metrics';
import { cn } from '@/lib/utils';

/**
 * Chart legend that doubles as the series toggle.
 *
 * A metric with no data in the window is shown disabled rather than hidden, so
 * the absence is legible — a series quietly missing from a legend reads as one
 * that was never offered.
 */
export function SeriesToggles({
  available,
  visible,
  onToggle,
  unavailable,
}: {
  available: readonly MetricKey[];
  visible: readonly MetricKey[];
  onToggle: (key: MetricKey) => void;
  unavailable: ReadonlySet<MetricKey>;
}) {
  const t = useTranslations('metrics');
  const tChart = useTranslations('chart');

  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={tChart('seriesLabel')}>
      {available.map((key) => {
        const metric = getMetric(key);
        const isOn = visible.includes(key);
        const isUnavailable = unavailable.has(key);

        return (
          <li key={key}>
            <button
              type="button"
              onClick={() => onToggle(key)}
              disabled={isUnavailable}
              aria-pressed={isOn}
              title={isUnavailable ? tChart('noDataInWindow') : undefined}
              className={cn(
                'flex items-center gap-1.5 rounded-[var(--radius-control)] border px-2.5 py-1 text-xs transition-colors duration-150 ease-out',
                isOn
                  ? 'border-border bg-surface text-text'
                  : 'border-transparent bg-surface-sunk text-text-muted hover:text-text',
                isUnavailable &&
                  'cursor-not-allowed opacity-40 hover:text-text-muted',
              )}
            >
              <span
                className="h-2.5 w-0.5 shrink-0 rounded-full"
                style={{
                  backgroundColor: isOn
                    ? `var(${metric.hue})`
                    : 'var(--text-muted)',
                }}
                aria-hidden
              />
              {t(`${metric.i18nKey}.label`)}
              <span className="text-text-muted">{metric.unit}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
