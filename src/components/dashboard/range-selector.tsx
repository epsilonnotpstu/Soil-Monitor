'use client';

import { useTranslations } from 'next-intl';
import { Segmented, SegmentedItem } from '@/components/ui/segmented';
import { useFormat } from '@/hooks/use-format';
import { isTimeRange, TIME_RANGES, type TimeRange } from '@/lib/series';

/**
 * Labels are built from the numeral formatter rather than written out in the
 * message files. Hardcoding "২৪ ঘ" in Bengali would leave this control showing
 * Bengali digits while every other number on the page followed the user's
 * numeral setting.
 */
const RANGE_PARTS: Record<
  TimeRange,
  { unit: 'hours' | 'days'; count: number }
> = {
  '1h': { unit: 'hours', count: 1 },
  '24h': { unit: 'hours', count: 24 },
  '7d': { unit: 'days', count: 7 },
  '30d': { unit: 'days', count: 30 },
};

export function RangeSelector({
  value,
  onChange,
}: {
  value: TimeRange;
  onChange: (range: TimeRange) => void;
}) {
  const t = useTranslations('range');
  const format = useFormat();

  return (
    <Segmented
      type="single"
      value={value}
      onValueChange={(next) => {
        // Radix emits '' when the active item is pressed again; ignoring that
        // keeps a range always selected.
        if (isTimeRange(next)) onChange(next);
      }}
      aria-label={t('label')}
    >
      {TIME_RANGES.map((range) => {
        const { unit, count } = RANGE_PARTS[range];
        return (
          <SegmentedItem key={range} value={range} className="numeric">
            {t(unit, { count: format.number(count) })}
          </SegmentedItem>
        );
      })}
    </Segmented>
  );
}
