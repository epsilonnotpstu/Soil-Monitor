'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { LocationSwitcher } from '@/components/dashboard/location-switcher';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Segmented, SegmentedItem } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useCalibrationRuns,
  useSaveCalibration,
} from '@/hooks/use-calibration';
import {
  ALL_LOCATIONS,
  resolveLocation,
  useDashboardParams,
} from '@/hooks/use-dashboard-params';
import { useFormat } from '@/hooks/use-format';
import { useLocations } from '@/hooks/use-readings';
import { usePairs } from '@/hooks/use-reference';
import {
  calibrate,
  firmwareConstants,
  MIN_POINTS,
  MIN_RANGE_SPAN,
  type CalibrationPoint,
} from '@/lib/calibration';
import { CALIBRATION_MODELS, type CalibrationModel } from '@/lib/schemas';
import { FirmwareBlock } from './firmware-block';
import { FitChart } from './fit-chart';
import { ResidualPlot } from './residual-plot';
import { RunHistory } from './run-history';

const HUE = '--moisture';

export function CalibrationView() {
  const t = useTranslations('calibration');
  const format = useFormat();

  const { locationChoice, setParams } = useDashboardParams();
  const locations = useLocations();
  const location = resolveLocation(
    locationChoice,
    locations.data?.locations ?? [],
  );

  const [model, setModel] = useState<CalibrationModel>('linear');
  const [includeLoose, setIncludeLoose] = useState(false);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedRuns, setSelectedRuns] = useState<string[]>([]);

  const pairsQuery = usePairs(location);
  const save = useSaveCalibration();
  const runs = useCalibrationRuns();

  /**
   * Calibration needs the node's raw ADC and the reference meter's moisture.
   * A pair missing either contributes nothing and is left out rather than
   * counted as a point the fit did not use.
   */
  const points: CalibrationPoint[] = useMemo(() => {
    const all = pairsQuery.data?.pairs ?? [];
    return all
      .filter((pair) =>
        includeLoose ? pair.quality !== 'distant' : pair.quality === 'close',
      )
      .flatMap((pair) => {
        const rawAdc = pair.node.moisture_raw_adc;
        const moisture = pair.reference.pms_714_moisture;
        if (typeof rawAdc !== 'number' || typeof moisture !== 'number') {
          return [];
        }
        return [{ rawAdc, moisture, id: pair.reference.id }];
      });
  }, [pairsQuery.data, includeLoose]);

  const result = useMemo(() => calibrate(points, model), [points, model]);

  const code = useMemo(() => {
    if (result.status !== 'fitted') return null;
    return firmwareConstants(result, {
      name: name.trim() || t('untitled'),
      createdIso: new Date().toISOString(),
    });
  }, [result, name, t]);

  const comparedRuns = useMemo(
    () => (runs.data?.rows ?? []).filter((r) => selectedRuns.includes(r.id)),
    [runs.data, selectedRuns],
  );

  function toggleRun(id: string) {
    setSelectedRuns((previous) =>
      previous.includes(id)
        ? previous.filter((r) => r !== id)
        : // Two at a time: a side-by-side comparison, not a pile.
          [...previous.slice(-1), id],
    );
  }

  function handleSave() {
    if (result.status !== 'fitted' || name.trim() === '') return;

    save.mutate({
      name: name.trim(),
      metric: 'moisture',
      model: result.model,
      coefficients: [...result.fit.coefficients],
      n: result.n,
      r2: result.r2,
      rmse: result.rmse,
      range_covered: result.span,
      point_ids: result.pointIds,
      notes: notes.trim() || null,
    });
  }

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
          value={model}
          onValueChange={(value) => {
            if (value === 'linear' || value === 'poly2') setModel(value);
          }}
          aria-label={t('modelLabel')}
        >
          {CALIBRATION_MODELS.map((option) => (
            <SegmentedItem key={option} value={option}>
              {t(`model.${option}`)}
            </SegmentedItem>
          ))}
        </Segmented>

        <label className="flex items-center gap-2 text-sm text-text-muted">
          <input
            type="checkbox"
            checked={includeLoose}
            onChange={(e) => setIncludeLoose(e.target.checked)}
            className="size-4 accent-[var(--accent)]"
          />
          {t('includeLoose')}
        </label>
      </div>

      {pairsQuery.isPending ? (
        <Card>
          <CardContent className="flex flex-col gap-3">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>
      ) : result.status === 'blocked' ? (
        <Card>
          <CardContent className="flex flex-col gap-2">
            <p className="text-sm text-text">
              {result.blocker === 'too_few_points'
                ? t('blockedTooFew', {
                    have: format.number(result.n),
                    need: format.number(MIN_POINTS),
                  })
                : t('blockedFitFailed')}
            </p>
            <p className="text-sm text-text-muted">
              {result.blocker === 'too_few_points'
                ? t('blockedTooFewWhy')
                : t('blockedFitFailedWhy')}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {result.warnings.includes('narrow_range') && (
            <div
              role="alert"
              className="rounded-[var(--radius-card)] border border-border bg-warn-soft p-4"
            >
              <p className="text-sm font-semibold text-text">
                {t('narrowRangeTitle')}
              </p>
              <p className="mt-1 text-sm text-text-muted">
                {t('narrowRangeBody', {
                  span: format.reading(result.span, 1),
                  need: format.number(MIN_RANGE_SPAN),
                  min: format.reading(result.min, 1),
                  max: format.reading(result.max, 1),
                  r2: format.reading(result.r2, 4),
                })}
              </p>
            </div>
          )}

          {result.warnings.includes('few_points_for_poly2') && (
            <p className="text-sm text-warn">{t('fewPointsPoly2')}</p>
          )}

          <div className="grid gap-4 xl:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t('fitTitle')}</CardTitle>
                <CardDescription>
                  {t('fitSummary', {
                    n: format.number(result.n),
                    r2: format.reading(result.r2, 4),
                    rmse: format.reading(result.rmse, 3),
                    span: format.reading(result.span, 1),
                  })}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <FitChart
                  points={points}
                  predict={result.fit.predict}
                  hue={HUE}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t('residualTitle')}</CardTitle>
                <CardDescription>{t('residualNote')}</CardDescription>
              </CardHeader>
              <CardContent>
                <ResidualPlot residuals={result.residuals} hue={HUE} />
              </CardContent>
            </Card>
          </div>

          {code && (
            <Card>
              <CardHeader>
                <CardTitle>{t('firmwareTitle')}</CardTitle>
              </CardHeader>
              <CardContent>
                <FirmwareBlock code={code} />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>{t('saveTitle')}</CardTitle>
              <CardDescription>{t('saveNote')}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t('runName')} required>
                  {(props) => (
                    <Input
                      {...props}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={t('runNamePlaceholder')}
                    />
                  )}
                </Field>
                <Field label={t('runNotes')}>
                  {(props) => (
                    <Input
                      {...props}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  )}
                </Field>
              </div>

              {save.isError && (
                <ErrorState error={save.error} onRetry={() => save.reset()} />
              )}

              {save.isSuccess && (
                <p className="rounded-[var(--radius-control)] border border-border bg-ok-soft px-3 py-2 text-sm text-ok">
                  {t('saved')}
                </p>
              )}

              <div>
                <Button
                  variant="primary"
                  size="lg"
                  onClick={handleSave}
                  disabled={save.isPending || name.trim() === ''}
                >
                  {t('saveRun')}
                </Button>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      <RunHistory selected={selectedRuns} onToggleSelect={toggleRun} />

      {comparedRuns.length === 2 && (
        <Card>
          <CardHeader>
            <CardTitle>{t('compareTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2">
              {comparedRuns.map((run) => (
                <div
                  key={run.id}
                  className="rounded-[var(--radius-control)] border border-border p-3"
                >
                  <p className="text-sm font-semibold">{run.name ?? run.id}</p>
                  <dl className="mt-2 flex flex-col gap-1 text-xs">
                    {[
                      ['n', format.reading(run.n, 0)],
                      ['R²', format.reading(run.r2, 4)],
                      ['RMSE', format.reading(run.rmse, 3)],
                      [t('colRange'), format.reading(run.range_covered, 1)],
                      [t('colModel'), run.model ?? '—'],
                    ].map(([label, value]) => (
                      <div key={label} className="flex justify-between gap-4">
                        <dt className="text-text-muted">{label}</dt>
                        <dd className="numeric">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <pre className="numeric mt-2 overflow-x-auto rounded-[4px] bg-surface-sunk p-2 text-[11px]">
                    <code>{JSON.stringify(run.coefficients)}</code>
                  </pre>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
