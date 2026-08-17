import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader } from '@/components/shell/page-header';
import { Card, CardContent } from '@/components/ui/card';

export default async function Page({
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
        title={t('calibration.title')}
        subtitle={t('calibration.subtitle')}
      />
      <Card>
        <CardContent>
          <p className="text-sm text-text-muted">{t('pending')}</p>
        </CardContent>
      </Card>
    </>
  );
}
