import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Suspense } from 'react';
import { RecordsView } from '@/components/records/records-view';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import { PageHeader } from '@/components/shell/page-header';
import { Skeleton } from '@/components/ui/skeleton';

export default async function RecordsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: 'pages' });

  return (
    <>
      <PageHeader title={t('records.title')} subtitle={t('records.subtitle')} />
      {/* Reads the query string, so the static export needs a boundary here. */}
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <ErrorBoundary>
          <RecordsView />
        </ErrorBoundary>
      </Suspense>
    </>
  );
}
