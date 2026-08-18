'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { useSettings } from '@/components/providers/settings-provider';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useFormat } from '@/hooks/use-format';
import type { ReferenceReading } from '@/lib/schemas';
import {
  MIN_EC_FOR_SCALE,
  MIN_ROWS_FOR_SCALE,
  recoverTdsScale,
} from '@/lib/tds-scale';

/**
 * The PCD-431's TDS scale, measured rather than assumed.
 *
 * `docs/ASSUMPTIONS.md` carries this as its first unticked open item: nobody
 * has confirmed whether the meter multiplies EC by 0.5 or by 0.7, and the two
 * differ by 40%. The app cannot ask the meter — but every reference row already
 * holds an EC and a TDS from the same instrument on the same sample, so the
 * factor is one division away.
 *
 * Three outcomes, all of them honest: not enough rows to say; rows that
 * disagree with each other; or a measured factor, with the published scale it
 * matches named only when it genuinely matches one. The card also compares the
 * measurement against what the user chose in settings, because a disagreement
 * between those two means one of them is wrong and no TDS figure should be
 * trusted until it is resolved.
 */
export function TdsScaleCard({
  references,
}: {
  references: readonly ReferenceReading[];
}) {
  const t = useTranslations('analysis');
  const tScale = useTranslations('settings.tdsScale');
  const format = useFormat();
  const { tdsScaleSetting } = useSettings();

  const recovered = useMemo(() => recoverTdsScale(references), [references]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('scaleTitle')}</CardTitle>
        <CardDescription>{t('scaleNote')}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {recovered.status === 'insufficient' ? (
          <p className="text-sm text-text-muted">
            {t('scaleInsufficient', {
              have: format.number(recovered.n),
              need: format.number(MIN_ROWS_FOR_SCALE),
              minEc: format.number(MIN_EC_FOR_SCALE),
            })}
          </p>
        ) : recovered.status === 'inconsistent' ? (
          <p className="text-sm text-warn">
            {t('scaleInconsistent', {
              k: format.reading(recovered.k, 3),
              spread: format.reading(recovered.spread, 3),
              n: format.number(recovered.n),
            })}
          </p>
        ) : (
          <>
            <p className="numeric text-lg">
              {t('scaleRecovered', {
                k: format.reading(recovered.k, 3),
                n: format.number(recovered.n),
                spread: format.reading(recovered.spread, 3),
              })}
            </p>

            <p className="text-sm">
              {recovered.nearest === null
                ? t('scaleNoMatch')
                : t('scaleNearest', { scale: tScale(recovered.nearest) })}
            </p>

            {tdsScaleSetting === 'unconfirmed' ? (
              <p className="text-xs text-warn">{t('scaleSettingUnset')}</p>
            ) : recovered.nearest === tdsScaleSetting ? (
              <p className="text-xs text-ok">{t('scaleMatchesSetting')}</p>
            ) : (
              <p className="text-xs text-danger">
                {t('scaleConflictsSetting', {
                  setting: tScale(tdsScaleSetting),
                  measured: format.reading(recovered.k, 3),
                })}
              </p>
            )}
          </>
        )}

        {recovered.samples.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-text-muted">
                  <th className="py-1.5 pr-3 font-normal">{t('colRow')}</th>
                  <th className="py-1.5 pr-3 text-right font-normal">
                    {t('colScaleEc')}
                  </th>
                  <th className="py-1.5 pr-3 text-right font-normal">
                    {t('colScaleTds')}
                  </th>
                  <th className="py-1.5 text-right font-normal">
                    {t('colScaleK')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {recovered.samples.map((sample) => (
                  <tr key={sample.id} className="border-b border-border">
                    <td className="numeric py-1.5 pr-3">{sample.id}</td>
                    <td className="numeric py-1.5 pr-3 text-right">
                      {format.reading(sample.ecUsCm, 0)}
                    </td>
                    <td className="numeric py-1.5 pr-3 text-right">
                      {format.reading(sample.tdsPpm, 0)}
                    </td>
                    <td className="numeric py-1.5 text-right">
                      {format.reading(sample.k, 3)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
