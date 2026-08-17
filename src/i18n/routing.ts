import { defineRouting } from 'next-intl/routing';

/**
 * Bengali is the default, not a translation of an English original. Both locales
 * are always prefixed in the URL: the mobile target is a static export with no
 * server to negotiate a locale at request time, so an unprefixed route would
 * have nothing to resolve against.
 */
export const locales = ['bn', 'en'] as const;

export type AppLocale = (typeof locales)[number];

export const defaultLocale: AppLocale = 'bn';

export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: 'always',
});

/** Written-out language names, each in its own language. */
export const localeNames: Record<AppLocale, string> = {
  bn: 'বাংলা',
  en: 'English',
};

/** BCP-47 tags for Intl formatting. */
export const localeTags: Record<AppLocale, string> = {
  bn: 'bn-BD',
  en: 'en-GB',
};
