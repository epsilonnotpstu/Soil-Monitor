'use client';

import { ChevronDown, MapPin } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useFormat } from '@/hooks/use-format';
import { ageSeconds, useNow } from '@/hooks/use-now';
import type { SensorLocation } from '@/lib/schemas';

/**
 * Point selector.
 *
 * Each option carries its last-seen time, because "P-01" alone does not say
 * whether that point is currently reporting or was last touched in June. The
 * selection lives in the URL so a view can be shared.
 */
export function LocationSwitcher({
  locations,
  value,
  onChange,
  isLoading,
}: {
  locations: readonly SensorLocation[];
  value: string | null;
  onChange: (location: string | null) => void;
  isLoading: boolean;
}) {
  const t = useTranslations('location');
  const format = useFormat();
  const now = useNow();

  const label = value ?? t('all');

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="md" disabled={isLoading}>
          <MapPin className="text-moisture" aria-hidden />
          <span className="max-w-32 truncate">{label}</span>
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-56">
        <DropdownMenuLabel>{t('label')}</DropdownMenuLabel>

        <DropdownMenuCheckboxItem
          checked={value === null}
          onSelect={() => onChange(null)}
        >
          {t('all')}
        </DropdownMenuCheckboxItem>

        {locations.length > 0 && <DropdownMenuSeparator />}

        {locations.map((location) => {
          const age = ageSeconds(now, location.lastSeen);

          return (
            <DropdownMenuCheckboxItem
              key={location.location}
              checked={value === location.location}
              onSelect={() => onChange(location.location)}
            >
              <span className="flex w-full items-baseline justify-between gap-4">
                <span>{location.location}</span>
                <span className="text-xs text-text-muted">
                  {age === null ? '' : format.age(age)}
                </span>
              </span>
            </DropdownMenuCheckboxItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
