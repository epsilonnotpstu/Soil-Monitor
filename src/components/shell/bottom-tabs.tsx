'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { navItems } from './nav-items';

/**
 * Mobile navigation.
 *
 * `pb-[env(safe-area-inset-bottom)]` keeps the tabs clear of the gesture bar on
 * notched devices, which is where this app is mostly used — a phone in a field.
 */
export function BottomTabs() {
  const t = useTranslations('nav');
  const pathname = usePathname();

  return (
    <nav
      aria-label={t('label')}
      className="sticky bottom-0 z-40 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="flex">
        {navItems.map(({ href, key, icon: Icon }) => {
          const active =
            href === '/' ? pathname === '/' : pathname.startsWith(href);
          return (
            <li key={key} className="flex-1">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] transition-colors duration-150 ease-out',
                  active ? 'text-accent' : 'text-text-muted',
                )}
              >
                <Icon className="size-5 shrink-0" aria-hidden />
                <span className="text-center leading-tight">{t(key)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
