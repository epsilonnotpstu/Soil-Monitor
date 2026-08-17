'use client';

import { useTranslations } from 'next-intl';
import { useSettings } from '@/components/providers/settings-provider';
import { Segmented, SegmentedItem } from '@/components/ui/segmented';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { isNumerals, NUMERAL_SYSTEMS } from '@/lib/format';

export function NumeralSetting() {
  const t = useTranslations('settings.numerals');
  const { numerals, setNumerals } = useSettings();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('label')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent>
        <Segmented
          type="single"
          value={numerals}
          onValueChange={(value) => {
            // Radix emits '' when the active item is pressed again; keeping the
            // current value means the control can never end up unset.
            if (isNumerals(value)) setNumerals(value);
          }}
          aria-label={t('label')}
        >
          {NUMERAL_SYSTEMS.map((system) => (
            <SegmentedItem key={system} value={system} className="numeric">
              {t(system)}
            </SegmentedItem>
          ))}
        </Segmented>
      </CardContent>
    </Card>
  );
}
