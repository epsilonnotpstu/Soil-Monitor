'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { Field } from '@/components/ui/field';
import { Input, NumberInput, TextArea } from '@/components/ui/input';
import { Segmented, SegmentedItem } from '@/components/ui/segmented';
import { useSubmitReference } from '@/hooks/use-reference';
import { isBelowCalibratedSpan, SALINITY_PEN } from '@/lib/instruments';
import { getSampleType, sampleTypes } from '@/lib/sample-types';
import {
  referenceInputSchema,
  type SampleType,
  type SensorLocation,
} from '@/lib/schemas';

type FormState = {
  location: string;
  sampleType: SampleType;
  depth: string;
  pms714: string;
  ec: string;
  tds: string;
  ecTemp: string;
  salinity: string;
  salinityTemp: string;
  observer: string;
  notes: string;
};

const EMPTY: FormState = {
  location: '',
  sampleType: 'soil_insitu',
  depth: '',
  pms714: '',
  ec: '',
  tds: '',
  ecTemp: '',
  salinity: '',
  salinityTemp: '',
  observer: '',
  notes: '',
};

/** Blank stays null. Never zero — a blank field is not a measurement of zero. */
function toNumberOrNull(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

export function ReferenceForm({
  locations,
  defaultLocation,
}: {
  locations: readonly SensorLocation[];
  defaultLocation: string | null;
}) {
  const t = useTranslations('reference');
  const tSample = useTranslations('sampleType');
  const tCommon = useTranslations('common');

  const [form, setForm] = useState<FormState>(() => ({
    ...EMPTY,
    location: defaultLocation ?? '',
  }));
  const [submitted, setSubmitted] = useState(false);
  const submit = useSubmitReference();

  const definition = getSampleType(form.sampleType);
  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const salinityValue = toNumberOrNull(form.salinity);

  /**
   * The salinity pen is calibrated at 7 and 40 ppt. A 1:5 soil extract usually
   * lands between 0 and 0.5, where the meter is extrapolating well below
   * anything it was adjusted against. The reading is recorded and flagged —
   * never blocked — and excluded from salinity regressions by default.
   */
  const salinityBelowSpan =
    salinityValue !== null &&
    Number.isFinite(salinityValue) &&
    isBelowCalibratedSpan(SALINITY_PEN, salinityValue, 'ppt');

  const payload = useMemo(() => {
    const timestamp = new Date().toISOString();
    return {
      location: form.location.trim(),
      sample_type: form.sampleType,
      depth_cm: definition.fields.depth ? toNumberOrNull(form.depth) : null,
      pms_714_moisture: definition.fields.pms714
        ? toNumberOrNull(form.pms714)
        : null,
      pcd_431_ec_us_cm: definition.fields.pcd431
        ? toNumberOrNull(form.ec)
        : null,
      pcd_431_tds_ppm: definition.fields.pcd431
        ? toNumberOrNull(form.tds)
        : null,
      pcd_431_temp_c: definition.fields.pcd431
        ? toNumberOrNull(form.ecTemp)
        : null,
      salinity_meter_ppt: definition.fields.salinityPen
        ? toNumberOrNull(form.salinity)
        : null,
      salinity_meter_temp_c: definition.fields.salinityPen
        ? toNumberOrNull(form.salinityTemp)
        : null,
      observer: form.observer.trim() || null,
      notes: form.notes.trim() || null,
      timestamp,
    };
  }, [form, definition]);

  const validation = referenceInputSchema.safeParse(payload);

  const fieldError = (path: string): string | null => {
    if (!submitted || validation.success) return null;
    const issue = validation.error.issues.find(
      (i) => i.path.join('.') === path,
    );
    return issue ? t('invalid') : null;
  };

  /** At least one instrument reading, or the row records nothing. */
  const hasAnyReading =
    payload.pms_714_moisture !== null ||
    payload.pcd_431_ec_us_cm !== null ||
    payload.pcd_431_tds_ppm !== null ||
    payload.salinity_meter_ppt !== null;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!validation.success || !hasAnyReading) return;

    submit.mutate(validation.data, {
      onSuccess: () => {
        // Location and observer persist: the next reading is almost always the
        // same person at the same point, and retyping both is the fastest way
        // to make someone stop recording data.
        setForm((previous) => ({
          ...EMPTY,
          location: previous.location,
          observer: previous.observer,
          sampleType: previous.sampleType,
        }));
        setSubmitted(false);
      },
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('subtitle')}</CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          {/*
            Sample type first, and as a segmented control rather than a dropdown.
            It is the field observers get wrong most often, it changes which
            instruments even apply, and a dropdown hides the alternatives behind
            a tap.
          */}
          <Field
            label={t('sampleTypeLabel')}
            required
            hint={t('sampleTypeHint')}
          >
            {() => (
              <Segmented
                type="single"
                value={form.sampleType}
                onValueChange={(value) => {
                  if (value) set('sampleType', value as SampleType);
                }}
                className="flex-wrap"
                aria-label={t('sampleTypeLabel')}
              >
                {sampleTypes.map((sample) => (
                  <SegmentedItem
                    key={sample.key}
                    value={sample.key}
                    className="min-h-11"
                  >
                    {tSample(sample.i18nKey)}
                  </SegmentedItem>
                ))}
              </Segmented>
            )}
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={t('location')}
              required
              message={fieldError('location')}
              tone="danger"
            >
              {(props) => (
                <>
                  <Input
                    {...props}
                    list="known-locations"
                    value={form.location}
                    onChange={(e) => set('location', e.target.value)}
                    placeholder="P-01"
                  />
                  <datalist id="known-locations">
                    {locations.map((location) => (
                      <option
                        key={location.location}
                        value={location.location}
                      />
                    ))}
                  </datalist>
                </>
              )}
            </Field>

            {definition.fields.depth && (
              <Field
                label={t('depth')}
                unit="cm"
                message={fieldError('depth_cm')}
                tone="danger"
              >
                {(props) => (
                  <NumberInput
                    {...props}
                    value={form.depth}
                    onChange={(e) => set('depth', e.target.value)}
                  />
                )}
              </Field>
            )}
          </div>

          {definition.fields.pms714 && (
            <Field
              label={t('pms714')}
              unit="%"
              hint={t('pms714Hint')}
              message={fieldError('pms_714_moisture')}
              tone={fieldError('pms_714_moisture') ? 'danger' : 'neutral'}
            >
              {(props) => (
                <NumberInput
                  {...props}
                  value={form.pms714}
                  onChange={(e) => set('pms714', e.target.value)}
                />
              )}
            </Field>
          )}

          {definition.fields.pcd431 && (
            <div className="grid gap-4 sm:grid-cols-3">
              <Field
                label={t('ec')}
                unit="µS/cm"
                message={fieldError('pcd_431_ec_us_cm')}
                tone="danger"
              >
                {(props) => (
                  <NumberInput
                    {...props}
                    value={form.ec}
                    onChange={(e) => set('ec', e.target.value)}
                  />
                )}
              </Field>
              <Field
                label={t('tds')}
                unit="ppm"
                message={fieldError('pcd_431_tds_ppm')}
                tone="danger"
              >
                {(props) => (
                  <NumberInput
                    {...props}
                    value={form.tds}
                    onChange={(e) => set('tds', e.target.value)}
                  />
                )}
              </Field>
              <Field
                label={t('ecTemp')}
                unit="°C"
                message={fieldError('pcd_431_temp_c')}
                tone="danger"
              >
                {(props) => (
                  <NumberInput
                    {...props}
                    value={form.ecTemp}
                    onChange={(e) => set('ecTemp', e.target.value)}
                  />
                )}
              </Field>
            </div>
          )}

          {definition.fields.salinityPen && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={t('salinity')}
                unit="ppt"
                message={
                  fieldError('salinity_meter_ppt') ??
                  (salinityBelowSpan ? t('salinityBelowSpan') : null)
                }
                tone={fieldError('salinity_meter_ppt') ? 'danger' : 'warn'}
              >
                {(props) => (
                  <NumberInput
                    {...props}
                    value={form.salinity}
                    onChange={(e) => set('salinity', e.target.value)}
                  />
                )}
              </Field>
              <Field
                label={t('salinityTemp')}
                unit="°C"
                message={fieldError('salinity_meter_temp_c')}
                tone="danger"
              >
                {(props) => (
                  <NumberInput
                    {...props}
                    value={form.salinityTemp}
                    onChange={(e) => set('salinityTemp', e.target.value)}
                  />
                )}
              </Field>
            </div>
          )}

          <p className="text-xs text-text-muted">{t('notApplicable')}</p>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('observer')}>
              {(props) => (
                <Input
                  {...props}
                  value={form.observer}
                  onChange={(e) => set('observer', e.target.value)}
                />
              )}
            </Field>
          </div>

          <Field label={t('notes')}>
            {(props) => (
              <TextArea
                {...props}
                value={form.notes}
                onChange={(e) => set('notes', e.target.value)}
                placeholder={t('notesPlaceholder')}
              />
            )}
          </Field>

          {submitted && !hasAnyReading && (
            <p className="text-sm text-danger">{t('needOneReading')}</p>
          )}

          {submit.isError && (
            <ErrorState error={submit.error} onRetry={() => submit.reset()} />
          )}

          {submit.isSuccess && (
            <p className="rounded-[var(--radius-control)] border border-border bg-ok-soft px-3 py-2 text-sm text-ok">
              {t('saved')}
            </p>
          )}

          <div className="flex items-center gap-3">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={submit.isPending}
            >
              {submit.isPending ? tCommon('loading') : t('save')}
            </Button>
            <p className="text-xs text-text-muted">{t('timestampNote')}</p>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
