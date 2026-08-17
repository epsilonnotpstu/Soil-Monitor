'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { navItems } from './nav-items';

/** Desktop navigation. Hidden below `lg`, where the bottom tab bar takes over. */
export function Sidebar() {
  const t = useTranslations('nav');
  const tApp = useTranslations('app');
  const pathname = usePathname();

  return (
    <nav
      aria-label={t('label')}
      className="hidden w-60 shrink-0 flex-col border-r border-border bg-surface lg:flex"
    >
      <div className="border-b border-border px-4 py-4">
        <p className="text-base font-semibold">{tApp('name')}</p>
        <p className="text-xs text-text-muted">{tApp('tagline')}</p>
      </div>

      <ul className="flex flex-1 flex-col gap-1 p-2">
        {navItems.map(({ href, key, icon: Icon }) => {
          const active =
            href === '/' ? pathname === '/' : pathname.startsWith(href);
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-3 rounded-[var(--radius-control)] px-3 py-2 text-sm transition-colors duration-150 ease-out',
                  active
                    ? 'bg-accent-soft text-accent'
                    : 'text-text-muted hover:bg-surface-sunk hover:text-text',
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                <span>{t(key)}</span>
              </Link>
            </li>
          );
        })}
      </ul>

      <p className="px-4 pb-4 text-xs leading-relaxed text-text-muted/70">
        {tApp('institution')}
      </p>
    </nav>
  );
}
