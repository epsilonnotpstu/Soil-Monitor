import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import { DashboardView } from '@/components/dashboard/dashboard-view';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import { PageHeader } from '@/components/shell/page-header';
import { MetricCardSkeleton } from '@/components/ui/skeleton';

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: 'dashboard' });

  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />
      {/*
        DashboardView reads the query string, so it needs a Suspense boundary for
        the static export to prerender this route at build time.
      */}
      <Suspense fallback={<DashboardFallback />}>
        <ErrorBoundary>
          <DashboardView />
        </ErrorBoundary>
      </Suspense>
    </>
  );
}

function DashboardFallback() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 7 }, (_, index) => (
        <MetricCardSkeleton key={index} />
      ))}
    </div>
  );
}
