'use client';

import { Settings } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Suspense } from 'react';
import { ThemeToggle } from '@/components/theme/theme-toggle';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { LocaleSwitcher } from './locale-switcher';
import { StatusIndicator } from './status-indicator';

export function Header() {
  const t = useTranslations('nav');
  const tApp = useTranslations('app');

  return (
    /* The top padding clears the status bar on a notched device. */
    <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-surface/95 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur-sm supports-[backdrop-filter]:bg-surface/80">
      <div className="min-w-0 lg:hidden">
        <p className="truncate text-sm font-semibold">{tApp('name')}</p>
      </div>

      <StatusIndicator className="min-w-0 flex-1" />

      <div className="flex shrink-0 items-center gap-1">
        {/* useSearchParams needs a boundary so the static export can prerender. */}
        <Suspense fallback={<div className="size-9" />}>
          <LocaleSwitcher />
        </Suspense>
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
