'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { LocationSwitcher } from '@/components/dashboard/location-switcher';
import { RangeSelector } from '@/components/dashboard/range-selector';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Segmented, SegmentedItem } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ALL_LOCATIONS,
  resolveLocation,
  useDashboardParams,
} from '@/hooks/use-dashboard-params';
import { useLocations, useReadings } from '@/hooks/use-readings';
import { useReferenceReadings } from '@/hooks/use-reference';
import {
  dailySummaries,
  dataQuality,
  diurnalProfile,
  findOutliers,
  outlierCandidates,
  type Outlier,
} from '@/lib/analysis';
import {
  correlationMatrix,
  coverage,
  crossCorrelation,
} from '@/lib/correlation';
import { getMetric, liveMetrics, metrics, type MetricKey } from '@/lib/metrics';
import { CorrelationGrid } from './correlation-grid';
import { DailySummaryTable } from './daily-summary-table';
import { DiurnalChart } from './diurnal-chart';
import { LagChart } from './lag-chart';
import { MoistureRainOverlay } from './moisture-rain-overlay';
import { OutlierReview } from './outlier-review';
import { QualityPanel } from './quality-panel';
import { SalinityCard } from './salinity-card';

/** Metrics with a genuine daily cycle worth profiling. */
const DIURNAL_KEYS: MetricKey[] = ['soil_temp_c', 'air_temp_c', 'rh'];

export function AnalysisView() {
  const t = useTranslations('analysis');
  const tMetrics = useTranslations('metrics');

  const { range, locationChoice, setParams } = useDashboardParams();
  const locations = useLocations();
  const location = resolveLocation(
    locationChoice,
    locations.data?.locations ?? [],
  );

  const [diurnalKey, setDiurnalKey] = useState<MetricKey>('soil_temp_c');
  const [dailyKey, setDailyKey] = useState<MetricKey>('moisture');

  const readingsQuery = useReadings({ range, location });
  const referenceQuery = useReferenceReadings(location);

  const readings = useMemo(
    () => readingsQuery.data?.rows ?? [],
    [readingsQuery.data],
  );

  const quality = useMemo(
    () =>
      dataQuality(
        readings,
        metrics.map((m) => m.key),
      ),
    [readings],
  );

  const correlationKeys = useMemo(() => liveMetrics.map((m) => m.key), []);

  const cells = useMemo(
    () => correlationMatrix(readings, correlationKeys),
    [readings, correlationKeys],
  );

  const cover = useMemo(() => coverage(readings), [readings]);

  const lagPoints = useMemo(
    () => crossCorrelation(readings, 'soil_temp_c', 'air_temp_c', 12),
    [readings],
  );

  const diurnal = useMemo(
    () => diurnalProfile(readings, diurnalKey),
    [readings, diurnalKey],
  );

  const daily = useMemo(
    () => dailySummaries(readings, dailyKey),
    [readings, dailyKey],
  );

  const outliers = useMemo(() => {
    const found: Outlier[] = [];
    for (const key of outlierCandidates(liveMetrics.map((m) => m.key))) {
      found.push(...findOutliers(readings, key));
    }
    // Most deviant first: the ones worth a look are at the top.
    return found.sort((a, b) => b.deviation - a.deviation).slice(0, 50);
  }, [readings]);

  if (readingsQuery.isError) {
    return (
      <ErrorState
        error={readingsQuery.error}
        onRetry={() => void readingsQuery.refetch()}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <LocationSwitcher
          locations={locations.data?.locations ?? []}
          value={location}
          onChange={(next) => setParams({ loc: next ?? ALL_LOCATIONS })}
          isLoading={locations.isPending}
        />
        <RangeSelector
          value={range}
          onChange={(next) => setParams({ range: next })}
        />
      </div>

      {readingsQuery.isPending ? (
        <Card>
          <CardContent className="flex flex-col gap-3">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>
      ) : readings.length === 0 ? (
        <Card>
          <CardContent>
            <p className="text-sm text-text-muted">{t('noData')}</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <QualityPanel stats={quality} />

          <MoistureRainOverlay readings={readings} />

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t('diurnalTitle')}</CardTitle>
                <CardDescription>{t('diurnalNote')}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <Segmented
                  type="single"
                  value={diurnalKey}
                  onValueChange={(value) => {
                    if (DIURNAL_KEYS.includes(value as MetricKey)) {
                      setDiurnalKey(value as MetricKey);
                    }
                  }}
                  aria-label={t('diurnalTitle')}
                >
                  {DIURNAL_KEYS.map((key) => (
                    <SegmentedItem key={key} value={key}>
                      {tMetrics(`${getMetric(key).i18nKey}.label`)}
                    </SegmentedItem>
                  ))}
                </Segmented>
                <DiurnalChart buckets={diurnal} metricKey={diurnalKey} />
              </CardContent>
            </Card>

            <LagChart points={lagPoints} />
          </div>

          <CorrelationGrid
            cells={cells}
            keys={correlationKeys}
            coverage={cover}
          />

          <SalinityCard references={referenceQuery.data?.rows ?? []} />

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t('dailyPickerTitle')}</CardTitle>
              </CardHeader>
              <CardContent>
                <Segmented
                  type="single"
                  value={dailyKey}
                  onValueChange={(value) => {
                    if (liveMetrics.some((m) => m.key === value)) {
                      setDailyKey(value as MetricKey);
                    }
                  }}
                  className="flex-wrap"
                  aria-label={t('dailyPickerTitle')}
                >
                  {liveMetrics.map((metric) => (
                    <SegmentedItem key={metric.key} value={metric.key}>
                      {tMetrics(`${metric.i18nKey}.label`)}
                    </SegmentedItem>
                  ))}
                </Segmented>
              </CardContent>
            </Card>

            <DailySummaryTable summaries={daily} metricKey={dailyKey} />
          </div>

          <OutlierReview outliers={outliers} scanned={readings.length} />
        </>
      )}
    </div>
  );
}
