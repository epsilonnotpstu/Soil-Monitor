import { hasLocale } from 'next-intl';
import { getRequestConfig } from 'next-intl/server';
import { routing } from './routing';

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  const messages = (await import(`../messages/${locale}.json`)).default;

  return {
    locale,
    messages,
    /*
     * The field site is in Bangladesh and every timestamp in the sheet describes
     * something that happened there, so both locales format in Dhaka time. A
     * reading shown in the viewer's local zone would silently disagree with the
     * observer's field notes.
     */
    timeZone: 'Asia/Dhaka',
    formats: {
      number: {
        // Western digits by default even in Bengali: they align in tables and
        // axes, and the settings toggle can switch prose to Bengali numerals.
        reading: { useGrouping: false, maximumFractionDigits: 2 },
      },
    },
    getMessageFallback({ key, namespace }) {
      // Surfaces the path instead of an empty string; check:messages fails the
      // build before this can reach a user, so it only appears during dev.
      return [namespace, key].filter(Boolean).join('.');
    },
    onError(error) {
      if (process.env.NODE_ENV === 'development') {
        throw error;
      }
    },
  };
});
