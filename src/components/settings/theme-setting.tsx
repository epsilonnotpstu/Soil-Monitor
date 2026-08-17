'use client';

import { useTranslations } from 'next-intl';
import { Segmented, SegmentedItem } from '@/components/ui/segmented';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { isTheme, THEMES, useTheme } from '@/components/theme/theme-provider';

export function ThemeSetting() {
  const t = useTranslations('theme');
  const { theme, setTheme } = useTheme();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('label')}</CardTitle>
      </CardHeader>
      <CardContent>
        <Segmented
          type="single"
          value={theme}
          onValueChange={(value) => {
            if (isTheme(value)) setTheme(value);
          }}
          aria-label={t('label')}
        >
          {THEMES.map((option) => (
            <SegmentedItem key={option} value={option}>
              {t(option)}
            </SegmentedItem>
          ))}
        </Segmented>
      </CardContent>
    </Card>
  );
}
