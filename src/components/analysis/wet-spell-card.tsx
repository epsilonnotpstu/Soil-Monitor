'use client';

import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useFormat } from '@/hooks/use-format';
import type { EspReading } from '@/lib/schemas';
import { findSpells } from '@/lib/wet-spells';

/**
 * How often and how long the surface was wet.
 *
 * The moisture overlay already shades these periods; this counts them. The two
 * caveats printed on the card are not decoration — the wet share is a share of
 * *observed* time rather than wall-clock time, because the node is unpowered
 * for hours at a stretch, and no millimetre figure appears anywhere because the
 * board detects wetness and cannot measure depth.
 */
export function WetSpellCard({ readings }: { readings: readonly EspReading[] }) {
  const t = useTranslations('analysis');
  const format = useFormat();

  const summary = useMemo(() => findSpells(readings), [readings]);

  const hasSpells = summary.spells.length > 0;

  const stats: { label: string; value: string }[] = [
    {
      label: t('spellWetCount'),
      value: format.number(summary.wetSpells),
    },
    {
      label: t('spellDryCount'),
      value: format.number(summary.drySpells),
    },
    {
      label: t('spellLongestWet'),
      value:
        summary.longestWet === null
          ? '—'
          : format.duration(summary.longestWet.seconds),
    },
    {
      label: t('spellLongestDry'),
      value:
        summary.longestDry === null
          ? '—'
          : format.duration(summary.longestDry.seconds),
    },
    {
      label: t('spellObserved'),
      value: format.duration(summary.observedSeconds),
    },
    {
      label: t('spellWetShare'),
      value:
        summary.wetFraction === null
          ? '—'
          : `${format.reading(summary.wetFraction * 100, 1)} %`,
    },
  ];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('spellTitle')}</CardTitle>
        <CardDescription>{t('spellNote')}</CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {!hasSpells ? (
          <p className="text-sm text-text-muted">{t('spellNoData')}</p>
        ) : (
          <dl className="grid gap-3 sm:grid-cols-3">
            {stats.map((stat) => (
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

        <p className="text-xs text-text-muted">{t('spellNoDepth')}</p>
      </CardContent>
    </Card>
  );
}
