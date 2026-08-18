import { defineRouting } from 'next-intl/routing';

/**
 * English only.
 *
 * The app shipped bilingual বাংলা/English; the Bengali half was removed on the
 * supervisor's instruction. The `[locale]` segment is kept rather than torn out
 * because it is what puts a correct `lang` on `<html>` before first paint, and
 * because the Capacitor export resolves every route by prefix — an unprefixed
 * route would have nothing to resolve against, there being no server to
 * negotiate at request time.
 */
export const locales = ['en'] as const;

export type AppLocale = (typeof locales)[number];

export const defaultLocale: AppLocale = 'en';

export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: 'always',
});

/** BCP-47 tags for Intl formatting. */
export const localeTags: Record<AppLocale, string> = {
  en: 'en-GB',
};
