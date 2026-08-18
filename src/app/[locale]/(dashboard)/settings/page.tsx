import { getTranslations, setRequestLocale } from 'next-intl/server';
import { TdsScaleSetting } from '@/components/settings/tds-scale-setting';
import { ThemeSetting } from '@/components/settings/theme-setting';
import { PageHeader } from '@/components/shell/page-header';

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: 'settings' });

  return (
    <>
      <PageHeader title={t('title')} />
      <div className="flex max-w-2xl flex-col gap-4">
        <ThemeSetting />
        <TdsScaleSetting />
      </div>
    </>
  );
}
