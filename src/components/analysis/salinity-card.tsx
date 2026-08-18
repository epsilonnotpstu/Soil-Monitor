'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Segmented, SegmentedItem } from '@/components/ui/segmented';
import { useFormat } from '@/hooks/use-format';
import {
  METER_TEMP_TOLERANCE_C,
  temperatureDisagreements,
} from '@/lib/meter-agreement';
import { salinityBasisFor } from '@/lib/sample-types';
import { sampleTypeSchema, type ReferenceReading } from '@/lib/schemas';
import {
  classifyIrrigationWater,
  classifySalinity,
  microSiemensToDeciSiemens,
  osmoticPotentialMPa,
  SOIL_TEXTURES,
  soilTextureKeys,
  type SoilTexture,
} from '@/lib/units';
import { cn } from '@/lib/utils';

/**
 * Salinity classification.
 *
 * The single most dangerous number in this app. ECe class bands are defined for
 * a *saturation extract*; a 1:5 extract reads roughly 5-14x lower, so applying
 * the bands to it directly understates salinity by close to an order of
 * magnitude and would misclassify every plot in the study.
 *
 * That mistake is prevented structurally rather than by care: `classifySalinity`
 * cannot be called without stating the basis, and a 1:5 reading with no texture
 * selected returns a relative ranking with no class at all. The texture selector
 * below is what turns a ranking into a class, and the factor it applied is shown
 * with the result every time.
 */
export function SalinityCard({
  references,
}: {
  references: readonly ReferenceReading[];
}) {
  const t = useTranslations('analysis');
  const tSalinity = useTranslations('salinity');
  const format = useFormat();
  const [texture, setTexture] = useState<SoilTexture | null>(null);

  const rows = references.flatMap((reference) => {
    const ec = reference.pcd_431_ec_us_cm;
    if (typeof ec !== 'number') return [];

    const parsedType = sampleTypeSchema.safeParse(reference.sample_type);
    if (!parsedType.success) return [];

    const dSm = microSiemensToDeciSiemens(ec);
    const basis = salinityBasisFor(parsedType.data, texture);
    return [
      {
        reference,
        sampleType: parsedType.data,
        dSm,
        assessment: classifySalinity(dSm, basis),
      },
    ];
  });

  const hasExtract = rows.some((r) => r.sampleType === 'soil_extract_1_5');
  const hasWater = rows.some(
    (r) => r.assessment.status === 'not_applicable',
  );

  const tempMismatches = useMemo(
    () => temperatureDisagreements(references),
    [references],
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('salinityTitle')}</CardTitle>
        <CardDescription>{tSalinity('caveat')}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {hasExtract && (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-text">{tSalinity('textureLabel')}</p>
            <Segmented
              type="single"
              value={texture ?? ''}
              onValueChange={(value) =>
                setTexture(
                  soilTextureKeys.includes(value as SoilTexture)
                    ? (value as SoilTexture)
                    : null,
                )
              }
              aria-label={tSalinity('textureLabel')}
            >
              {soilTextureKeys.map((key) => (
                <SegmentedItem key={key} value={key}>
                  {tSalinity(`texture.${key}`)}
                  <span className="ml-1.5 text-xs text-text-muted">
                    ×{SOIL_TEXTURES[key].min}–{SOIL_TEXTURES[key].max}
                  </span>
                </SegmentedItem>
              ))}
            </Segmented>
            <p className="text-xs text-text-muted">
              {texture === null
                ? tSalinity('textureUnset')
                : tSalinity('textureSet', {
                    factor: format.number(SOIL_TEXTURES[texture].factor),
                    min: format.number(SOIL_TEXTURES[texture].min),
                    max: format.number(SOIL_TEXTURES[texture].max),
                  })}
            </p>
          </div>
        )}

        {rows.length === 0 ? (
          <p className="text-sm text-text-muted">{tSalinity('noReadings')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map(({ reference, sampleType, dSm, assessment }) => (
              <li
                key={reference.id}
                className="rounded-[var(--radius-control)] border border-border p-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm">
                    {reference.location ?? '—'}
                    <span className="ml-2 text-xs text-text-muted">
                      {tSalinity(`sample.${sampleType}`)}
                    </span>
                  </span>
                  <span className="numeric text-sm">
                    {format.reading(dSm, 3)} dS/m
                  </span>
                </div>

                <div className="mt-2 text-sm">
                  {assessment.status === 'classified' && (
                    <>
                      <span
                        className={cn(
                          'inline-block rounded-[4px] px-2 py-0.5 text-xs',
                          'border border-border bg-surface-sunk',
                        )}
                      >
                        {tSalinity(`class.${assessment.class}`)}
                      </span>
                      {assessment.conversion && (
                        <p className="mt-1.5 text-xs text-text-muted">
                          {tSalinity('converted', {
                            measured: format.reading(
                              assessment.conversion.measuredDSm,
                              3,
                            ),
                            factor: format.number(assessment.conversion.factor),
                            ece: format.reading(assessment.eceDSm, 2),
                          })}
                        </p>
                      )}
                      {/*
                        Osmotic potential rides on the classified ECe, so it
                        inherits the 1:5 guardrail rather than offering a second
                        way around it: no texture, no class, no potential.
                      */}
                      <p className="numeric mt-1.5 text-xs text-text-muted">
                        {tSalinity('osmoticLabel')}{' '}
                        {tSalinity('osmotic', {
                          value: format.reading(
                            osmoticPotentialMPa(assessment.eceDSm),
                            3,
                          ),
                        })}
                      </p>
                    </>
                  )}

                  {assessment.status === 'relative_only' && (
                    <p className="text-xs text-warn">
                      {tSalinity('relativeOnly')}
                    </p>
                  )}

                  {assessment.status === 'not_applicable' && (
                    <>
                      <p className="text-xs text-text-muted">
                        {tSalinity('notApplicable')}
                      </p>
                      {(() => {
                        const water = classifyIrrigationWater(
                          reference.pcd_431_ec_us_cm ?? 0,
                        );
                        return (
                          <dl className="mt-1.5 flex flex-wrap gap-x-6 gap-y-1 text-xs">
                            <div>
                              <dt className="inline text-text-muted">
                                {tSalinity('waterRestrictionLabel')}:{' '}
                              </dt>
                              <dd className="inline">
                                {tSalinity(
                                  `restriction.${water.restriction}`,
                                )}
                              </dd>
                            </div>
                            <div>
                              <dt className="inline text-text-muted">
                                {tSalinity('waterHazardLabel')}:{' '}
                              </dt>
                              <dd className="inline">
                                {tSalinity(`hazard.${water.hazard}`)}
                              </dd>
                            </div>
                          </dl>
                        );
                      })()}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {hasWater && (
          <div className="border-t border-border pt-3">
            <p className="text-sm text-text">{tSalinity('waterTitle')}</p>
            <p className="mt-1 text-xs text-text-muted">
              {tSalinity('waterNote')}
            </p>
            <p className="mt-1 text-xs text-text-muted">
              {tSalinity('waterNoSodium')}
            </p>
          </div>
        )}

        {/*
          Both meters record the sample temperature and neither column has ever
          been used. They are a free consistency check — and only that. No
          temperature correction is applied to EC anywhere: the PCD-431 has ATC,
          so a second correction would double-correct.
        */}
        <div className="border-t border-border pt-3">
          <p className="text-sm text-text">{tSalinity('tempMismatchTitle')}</p>
          {tempMismatches.length === 0 ? (
            <p className="mt-1 text-xs text-text-muted">
              {tSalinity('tempMismatchNone')}
            </p>
          ) : (
            <ul className="mt-1 flex flex-col gap-1">
              {tempMismatches.map((mismatch) => (
                <li key={mismatch.id} className="numeric text-xs text-warn">
                  {tSalinity('tempMismatch', {
                    id: mismatch.id,
                    pcd: format.reading(mismatch.pcdTempC, 1),
                    pen: format.reading(mismatch.penTempC, 1),
                    diff: format.reading(mismatch.differenceC, 1),
                  })}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1 text-xs text-text-muted">
            {tSalinity('tempMismatchNote', {
              tolerance: format.number(METER_TEMP_TOLERANCE_C),
            })}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
