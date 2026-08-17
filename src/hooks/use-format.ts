'use client';

import { useLocale } from 'next-intl';
import { useMemo } from 'react';
import { useSettings } from '@/components/providers/settings-provider';
import {
  formatAge,
  formatDateTime,
  formatDelta,
  formatDuration,
  formatNumber,
  formatReading,
  type FormatContext,
} from '@/lib/format';
import { localeTags, type AppLocale } from '@/i18n/routing';

/**
 * Formatting helpers bound to the active locale and numeral preference.
 *
 * Components never construct an Intl formatter themselves — doing so would miss
 * the numeral setting and produce Western digits in a view the user asked to see
 * in Bengali.
 */
export function useFormat() {
  const locale = useLocale() as AppLocale;
  const { numerals } = useSettings();

  return useMemo(() => {
    const context: FormatContext = {
      tag: localeTags[locale] ?? 'en-GB',
      numerals,
    };

    return {
      context,
      number: (
        value: number | null | undefined,
        options?: Intl.NumberFormatOptions,
      ) => formatNumber(value, context, options),
      reading: (value: number | null | undefined, precision: number) =>
        formatReading(value, precision, context),
      delta: (value: number | null | undefined, precision: number) =>
        formatDelta(value, precision, context),
      age: (ageSeconds: number) => formatAge(ageSeconds, context),
      duration: (seconds: number) => formatDuration(seconds, context),
      dateTime: (
        iso: string | null | undefined,
        options?: Intl.DateTimeFormatOptions,
      ) => formatDateTime(iso, context, options),
    };
  }, [locale, numerals]);
}
