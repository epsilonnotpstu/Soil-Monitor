import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import { AnalysisView } from '@/components/analysis/analysis-view';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import { PageHeader } from '@/components/shell/page-header';
import { Skeleton } from '@/components/ui/skeleton';

export default async function AnalysisPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: 'pages' });

  return (
    <>
      <PageHeader
        title={t('analysis.title')}
        subtitle={t('analysis.subtitle')}
      />
      {/* Reads the query string, so the static export needs a boundary here. */}
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-96 w-full" />
          </div>
        }
      >
        <ErrorBoundary>
          <AnalysisView />
        </ErrorBoundary>
      </Suspense>
    </>
  );
}
