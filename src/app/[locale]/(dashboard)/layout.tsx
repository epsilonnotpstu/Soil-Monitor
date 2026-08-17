import { getTranslations, setRequestLocale } from 'next-intl/server';
import { BottomTabs } from '@/components/shell/bottom-tabs';
import { Header } from '@/components/shell/header';
import { OfflineBanner } from '@/components/shell/offline-banner';
import { PullToRefresh } from '@/components/shell/pull-to-refresh';
import { Sidebar } from '@/components/shell/sidebar';
import { routing } from '@/i18n/routing';

export default async function DashboardLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(
    routing.locales.includes(locale as (typeof routing.locales)[number])
      ? locale
      : routing.defaultLocale,
  );

  const t = await getTranslations({ locale, namespace: 'app' });

  return (
    <div className="flex min-h-dvh">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-[var(--radius-control)] focus:border focus:border-border focus:bg-surface focus:px-3 focus:py-2 focus:text-sm"
        >
          {t('skipToContent')}
        </a>

        {/*
          The banner sits above the header so an offline or misconfigured state
          is the first thing read, not something noticed after the numbers.
        */}
        <OfflineBanner />
        <Header />

        <PullToRefresh>
          <main id="main" className="flex-1 px-4 py-6 lg:px-8 lg:py-8">
            {children}
          </main>
        </PullToRefresh>

        <BottomTabs />
      </div>
    </div>
  );
}
