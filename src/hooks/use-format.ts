'use client';

import { useLocale } from 'next-intl';
import { useMemo } from 'react';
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
 * Formatting helpers bound to the active locale.
 *
 * Components never construct an Intl formatter themselves; going through here
 * is what keeps precision, the em-dash-for-missing rule and tabular digits
 * consistent across every card, axis and table in the app.
 */
export function useFormat() {
  const locale = useLocale() as AppLocale;

  return useMemo(() => {
    const context: FormatContext = {
      tag: localeTags[locale] ?? 'en-GB',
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
  }, [locale]);
}
