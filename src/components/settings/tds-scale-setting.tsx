'use client';

import { useTranslations } from 'next-intl';
import { useSettings } from '@/components/providers/settings-provider';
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
  isTdsScaleSetting,
  TDS_SCALE_SETTINGS,
  TDS_SCALES,
} from '@/lib/units';

/**
 * Which TDS scale the PCD-431 is configured for.
 *
 * Not a display preference. A conductivity meter does not measure TDS — it
 * measures EC and multiplies by a factor that depends on which salt mixture it
 * assumes, 0.5 on the NaCl scale or 0.7 on the "442" scale. The two differ by
 * 40%, and nothing in the reading itself reveals which was used.
 *
 * The default is `unconfirmed`, and it stays that way until a person checks the
 * meter. Everything scale-dependent in the app declines to render until then,
 * which is the honest behaviour: a missing TDS figure is recoverable, a TDS
 * figure that is quietly 40% wrong is not.
 */
export function TdsScaleSetting() {
  const t = useTranslations('settings.tdsScale');
  const format = useFormat();
  const { tdsScaleSetting, setTdsScaleSetting } = useSettings();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('label')}</CardTitle>
        <CardDescription>{t('description')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        <Segmented
          type="single"
          value={tdsScaleSetting}
          onValueChange={(value) => {
            // Radix emits '' when the active item is pressed again; keeping the
            // current value means the control can never end up unset.
            if (isTdsScaleSetting(value)) setTdsScaleSetting(value);
          }}
          aria-label={t('label')}
        >
          {TDS_SCALE_SETTINGS.map((setting) => (
            <SegmentedItem key={setting} value={setting}>
              {t(setting)}
              {setting !== 'unconfirmed' && (
                <span className="numeric ml-1.5 text-xs text-text-muted">
                  k = {format.number(TDS_SCALES[setting])}
                </span>
              )}
            </SegmentedItem>
          ))}
        </Segmented>
        <p className="text-xs text-text-muted">
          {tdsScaleSetting === 'unconfirmed' ? t('unset') : t('set')}
        </p>
      </CardContent>
    </Card>
  );
}
