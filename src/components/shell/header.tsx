'use client';

import { Settings } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { StatusIndicator } from './status-indicator';

export function Header() {
  const t = useTranslations('nav');
  const tApp = useTranslations('app');

  return (
    /* The top padding clears the status bar on a notched device. */
    <header className="surface-glass sticky top-0 z-30 flex items-center gap-3 border-b border-border px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
      {/*
        A thread of every destination hue along the top edge. It is the one
        piece of pure decoration in the app and it is deliberate: it sets the
        palette before any data has loaded, so an empty dashboard still reads as
        this app rather than as a blank screen.
      */}
      <span
        className="pointer-events-none absolute inset-x-0 top-0 h-0.5"
        style={{
          backgroundImage:
            'linear-gradient(90deg, var(--moisture), var(--salinity), var(--vpd), var(--humidity), var(--rain))',
        }}
        aria-hidden
      />

      <div className="min-w-0 lg:hidden">
        <p
          className="truncate text-sm font-bold tracking-tight"
          style={{
            backgroundImage:
              'linear-gradient(100deg, var(--moisture-ink), var(--vpd-ink))',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            color: 'transparent',
          }}
        >
          {tApp('name')}
        </p>
      </div>

      <StatusIndicator className="min-w-0 flex-1" />

      <div className="flex shrink-0 items-center gap-1">
        <ThemeToggle />
        <Button variant="ghost" size="icon" asChild aria-label={t('settings')}>
          <Link href="/settings">
            <Settings aria-hidden />
          </Link>
        </Button>
      </div>
    </header>
  );
}
