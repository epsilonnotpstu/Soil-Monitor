import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeader } from '@/components/shell/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { metrics } from '@/lib/metrics';

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: 'dashboard' });
  const tMetrics = await getTranslations({ locale, namespace: 'metrics' });
  const tNotes = await getTranslations({ locale, namespace: 'notes' });

  return (
    <>
      <PageHeader title={t('title')} subtitle={t('subtitle')} />

      {/*
        Phase 1 renders the registry itself, so the metric set, the per-metric
        hue and the disabled state for a sensor that has never reported are all
        visible and reviewable before any live data is wired in.
      */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {metrics.map((metric) => {
          const dead = metric.status === 'no-signal';
          return (
            <Card
              key={metric.key}
              className={dead ? 'bg-surface-sunk' : undefined}
              aria-disabled={dead || undefined}
            >
              <CardContent className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-0.5 shrink-0 rounded-full"
                    style={{ backgroundColor: `var(${metric.hue})` }}
                    aria-hidden
                  />
                  <span className="text-sm text-text-muted">
                    {tMetrics(`${metric.i18nKey}.label`)}
                  </span>
                </div>

                <div className="flex items-baseline gap-1.5">
                  <span
                    className={`numeric text-2xl ${dead ? 'text-text-muted/50' : 'text-text'}`}
                  >
                    —
                  </span>
                  <span className="text-sm text-text-muted">{metric.unit}</span>
                </div>

                {dead && (
                  <p className="text-xs text-text-muted">
                    {tNotes('noSignal')}
                  </p>
                )}
                {metric.expectedZeroNote && (
                  <p className="text-xs text-text-muted">
                    {tNotes(metric.expectedZeroNote)}
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <p className="mt-6 text-sm text-text-muted">{t('placeholder')}</p>
    </>
  );
}
