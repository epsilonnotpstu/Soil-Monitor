'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { LocationSwitcher } from '@/components/dashboard/location-switcher';
import { ReferenceForm } from '@/components/reference/reference-form';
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
import { useFormat } from '@/hooks/use-format';
import { useLocations } from '@/hooks/use-readings';
import { usePairs } from '@/hooks/use-reference';
import {
  comparisons,
  getComparison,
  isComparisonKey,
  uncertaintyForComparison,
} from '@/lib/comparisons';
import { PAIR_WARN_SECONDS } from '@/lib/pairing';
import type { PairsResponse } from '@/lib/schemas';
import { comparisonSummary, mean, type PairedSample } from '@/lib/stats';
import { BlandAltmanChart } from './bland-altman-chart';
import { PairsTable } from './pairs-table';
import { ScatterComparison } from './scatter-comparison';
import { StatsPanel } from './stats-panel';

export function CompareView() {
  const t = useTranslations('compare');
  const tMetrics = useTranslations('metrics');
  const format = useFormat();

  const { locationChoice, setParams } = useDashboardParams();
  const locations = useLocations();
  const location = resolveLocation(
    locationChoice,
    locations.data?.locations ?? [],
  );

  const [comparisonKey, setComparisonKey] = useState<'moisture' | 'tds'>(
    'moisture',
  );
  const [includeLoose, setIncludeLoose] = useState(false);

  const pairsQuery = usePairs(location);
  const comparison = getComparison(comparisonKey);

  /**
   * Pairs that actually carry both values for this comparison. A reference row
   * recording only salinity contributes nothing to a moisture comparison and is
   * excluded rather than counted as a missing point.
   */
  const usable = useMemo(() => {
    const all = pairsQuery.data?.pairs ?? [];
    return all.filter((pair) => {
      const nodeValue = pair.node[comparison.nodeField];
      const referenceValue = pair.reference[comparison.referenceField];
      return (
        typeof nodeValue === 'number' && typeof referenceValue === 'number'
      );
    });
  }, [pairsQuery.data, comparison]);

  const included = useMemo(
    () =>
      usable.filter((pair) =>
        includeLoose ? pair.quality !== 'distant' : pair.quality === 'close',
      ),
    [usable, includeLoose],
  );

  const samples: PairedSample[] = useMemo(
    () =>
      included.map((pair) => ({
        reference: pair.reference[comparison.referenceField] as number,
        node: pair.node[comparison.nodeField] as number,
        id: pair.reference.id,
      })),
    [included, comparison],
  );

  const summary = useMemo(() => comparisonSummary(samples), [samples]);

  const uncertainty = useMemo(
    () =>
      uncertaintyForComparison(
        comparison,
        mean(samples.map((s) => s.reference)),
      ),
    [comparison, samples],
  );

  const excludedByQuality = usable.length - included.length;

  if (pairsQuery.isError) {
    return (
      <ErrorState
        error={pairsQuery.error}
        onRetry={() => void pairsQuery.refetch()}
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

        <Segmented
          type="single"
          value={comparisonKey}
          onValueChange={(value) => {
            if (isComparisonKey(value)) setComparisonKey(value);
          }}
          aria-label={t('comparisonLabel')}
        >
          {comparisons.map((option) => (
            <SegmentedItem key={option.key} value={option.key}>
              {tMetrics(`${option.i18nKey}.label`)}
            </SegmentedItem>
          ))}
        </Segmented>
      </div>

      <ReferenceForm
        locations={locations.data?.locations ?? []}
        defaultLocation={location}
      />

      {pairsQuery.isPending ? (
        <Card>
          <CardContent className="flex flex-col gap-3">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>
      ) : (
        <>
          <PairingSummary
            data={pairsQuery.data}
            usableCount={usable.length}
            includedCount={included.length}
            excludedByQuality={excludedByQuality}
            includeLoose={includeLoose}
            onIncludeLooseChange={setIncludeLoose}
          />

          {samples.length > 0 ? (
            <>
              <div className="grid gap-4 xl:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle>{t('scatterTitle')}</CardTitle>
                    <CardDescription>
                      {uncertainty === null
                        ? t('noBand')
                        : t('bandNote', {
                            band: format.reading(
                              uncertainty,
                              comparison.precision,
                            ),
                            unit: comparison.unit,
                            model: comparison.instrument.model,
                          })}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ScatterComparison
                      samples={samples}
                      uncertainty={uncertainty}
                      unit={comparison.unit}
                      hue={comparison.hue}
                      precision={comparison.precision}
                    />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>{t('blandAltmanTitle')}</CardTitle>
                    <CardDescription>{t('blandAltmanNote')}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <BlandAltmanChart
                      samples={samples}
                      unit={comparison.unit}
                      hue={comparison.hue}
                    />
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>{t('statsTitle')}</CardTitle>
                  <CardDescription>{t('statsNote')}</CardDescription>
                </CardHeader>
                <CardContent>
                  <StatsPanel summary={summary} unit={comparison.unit} />
                </CardContent>
              </Card>

              <PairsTable
                pairs={included}
                comparison={comparison}
                warnSeconds={PAIR_WARN_SECONDS}
              />
            </>
          ) : (
            <Card>
              <CardContent>
                <p className="text-sm text-text-muted">
                  {usable.length === 0 ? t('noPairsExplain') : t('allExcluded')}
                </p>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function PairingSummary({
  data,
  usableCount,
  includedCount,
  excludedByQuality,
  includeLoose,
  onIncludeLooseChange,
}: {
  data: PairsResponse | undefined;
  usableCount: number;
  includedCount: number;
  excludedByQuality: number;
  includeLoose: boolean;
  onIncludeLooseChange: (value: boolean) => void;
}) {
  const t = useTranslations('compare');
  const format = useFormat();

  const unpaired = data?.unpaired ?? [];

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 text-sm">
          <span className="text-text-muted">
            {t('pairedCount', {
              included: format.number(includedCount),
              usable: format.number(usableCount),
            })}
          </span>
          {excludedByQuality > 0 && (
            <span className="text-warn">
              {t('excludedByGap', { count: format.number(excludedByQuality) })}
            </span>
          )}
          {unpaired.length > 0 && (
            <span className="text-text-muted">
              {t('unpairedCount', { count: format.number(unpaired.length) })}
            </span>
          )}
        </div>

        <label className="flex w-fit items-center gap-2 text-sm text-text-muted">
          <input
            type="checkbox"
            checked={includeLoose}
            onChange={(e) => onIncludeLooseChange(e.target.checked)}
            className="size-4 accent-[var(--accent)]"
          />
          {t('includeLoose')}
        </label>

        {unpaired.length > 0 && (
          <ul className="flex flex-col gap-1 border-t border-border pt-2 text-xs text-text-muted">
            {unpaired.slice(0, 5).map((entry) => (
              <li key={entry.reference.id}>
                {t('unpairedRow', {
                  id: entry.reference.id,
                  reason: t(`reason.${entry.reason}`),
                })}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
