'use client';

import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useSettings } from '@/components/providers/settings-provider';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useFormat } from '@/hooks/use-format';
import { penAgreement } from '@/lib/meter-agreement';
import type { ReferenceReading } from '@/lib/schemas';

/**
 * The salinity pen measured against the PCD-431.
 *
 * `docs/ASSUMPTIONS.md` §3 asserts that the pen extrapolates below its 7 ppt
 * calibration point and that the PCD-431 is the figure to trust. This card is
 * that assertion put to the test with the project's own method — the same
 * regression and limits of agreement used to judge the node against the
 * reference meters, turned on the reference meters themselves.
 *
 * It renders nothing numeric until the TDS scale is confirmed. Deriving ppt
 * from EC needs the factor, and a comparison computed at the wrong scale would
 * put a 40% bias into a chart whose whole purpose is to reveal bias.
 */
export function PenAgreementCard({
  references,
}: {
  references: readonly ReferenceReading[];
}) {
  const t = useTranslations('analysis');
  const tStats = useTranslations('stats');
  const format = useFormat();
  const { tdsScale } = useSettings();

  const [includeBelowSpan, setIncludeBelowSpan] = useState(false);

  const result = useMemo(
    () =>
      tdsScale === null
        ? null
        : penAgreement(references, tdsScale, { includeBelowSpan }),
    [references, tdsScale, includeBelowSpan],
  );

  const statRows =
    result?.summary === null || result === null
      ? []
      : [
          { label: tStats('n'), value: format.number(result.summary.n) },
          {
            label: tStats('pearsonR'),
            value: format.reading(result.summary.pearsonR, 3),
          },
          {
            label: tStats('slope'),
            value: format.reading(result.summary.slope, 3),
          },
          {
            label: tStats('bias'),
            value: format.reading(result.summary.bias, 3),
          },
          {
            label: tStats('rmse'),
            value: format.reading(result.summary.rmse, 3),
          },
        ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('penTitle')}</CardTitle>
        <CardDescription>{t('penNote')}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {result === null ? (
          <p className="text-sm text-warn">{t('penNeedsScale')}</p>
        ) : result.samples.length === 0 ? (
          <p className="text-sm text-text-muted">{t('penNoData')}</p>
        ) : (
          <>
            {statRows.length > 0 && (
              <dl className="grid gap-3 sm:grid-cols-3">
                {statRows.map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-[var(--radius-control)] border border-border p-3"
                  >
                    <dt className="text-sm text-text-muted">{stat.label}</dt>
                    <dd className="numeric mt-1 text-lg">{stat.value}</dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-text-muted">
                    <th className="py-1.5 pr-3 font-normal">{t('colRow')}</th>
                    <th className="py-1.5 pr-3 text-right font-normal">
                      {t('colScaleEc')}
                    </th>
                    <th className="py-1.5 pr-3 text-right font-normal">
                      {t('colPenDerived')}
                    </th>
                    <th className="py-1.5 text-right font-normal">
                      {t('colPenRead')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {result.samples.map((sample) => (
                    <tr key={sample.id} className="border-b border-border">
                      <td className="numeric py-1.5 pr-3">{sample.id}</td>
                      <td className="numeric py-1.5 pr-3 text-right">
                        {format.reading(sample.ecUsCm, 0)}
                      </td>
                      <td className="numeric py-1.5 pr-3 text-right">
                        {format.reading(sample.derivedPpt, 3)}
                      </td>
                      <td
                        className={`numeric py-1.5 text-right ${
                          sample.belowCalibratedSpan ? 'text-warn' : ''
                        }`}
                      >
                        {format.reading(sample.penPpt, 3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <label className="flex w-fit items-center gap-2 text-sm text-text-muted">
              <input
                type="checkbox"
                checked={includeBelowSpan}
                onChange={(e) => setIncludeBelowSpan(e.target.checked)}
                className="size-4 accent-[var(--accent)]"
              />
              {t('penIncludeBelow')}
            </label>

            {result.excludedBelowSpan > 0 && (
              <p className="text-xs text-warn">
                {t('penExcluded', {
                  count: format.number(result.excludedBelowSpan),
                })}
              </p>
            )}

            <p className="text-xs text-text-muted">{t('penBelowSpanNote')}</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
