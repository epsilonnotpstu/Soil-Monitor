'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { isActivePath, navItems } from './nav-items';

/**
 * Mobile navigation.
 *
 * `pb-[env(safe-area-inset-bottom)]` keeps the tabs clear of the gesture bar on
 * notched devices, which is where this app is mostly used — a phone in a field.
 *
 * Each tab wears its destination's hue, matching the sidebar, and the active
 * one gets a solid bar along the top edge as well as the colour. On a phone in
 * daylight the bar is doing most of the work; the colour is what makes the five
 * tabs distinguishable at a glance rather than five identical glyphs.
 */
export function BottomTabs() {
  const t = useTranslations('nav');
  const pathname = usePathname();

  return (
    <nav
      aria-label={t('label')}
      className="surface-glass sticky bottom-0 z-40 border-t border-border pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="flex">
        {navItems.map(({ href, key, icon: Icon, hue }) => {
          const active = isActivePath(pathname, href);
          return (
            <li key={key} className="flex-1">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex min-h-14 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] transition-colors duration-150 ease-out',
                  active ? 'font-semibold' : 'text-text-muted',
                )}
                style={
                  active
                    ? {
                        backgroundImage: `linear-gradient(180deg, var(${hue}-tint), transparent)`,
                        color: `var(${hue}-ink)`,
                      }
                    : undefined
                }
              >
                {active && (
                  <span
                    className="absolute inset-x-2 top-0 h-0.5 rounded-b-full"
                    style={{ backgroundColor: `var(${hue})` }}
                    aria-hidden
                  />
                )}
                <Icon
                  className={cn('size-5 shrink-0', !active && 'opacity-70')}
                  style={{ color: `var(${hue})` }}
                  aria-hidden
                />
                <span className="text-center leading-tight">{t(key)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
