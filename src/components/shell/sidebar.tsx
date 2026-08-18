'use client';

import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { isActivePath, navItems } from './nav-items';

/**
 * Desktop navigation. Hidden below `lg`, where the bottom tab bar takes over.
 *
 * Every destination carries its own hue, so the sidebar reads as five distinct
 * places rather than five rows of the same grey. The hue is always present on
 * the icon; the active row additionally takes the tinted ground, the coloured
 * label and a solid rail on its leading edge. Colour therefore says *which
 * section*, and weight says *where you are* — two separate signals, so neither
 * has to be inferred from the other.
 */
export function Sidebar() {
  const t = useTranslations('nav');
  const tApp = useTranslations('app');
  const pathname = usePathname();

  return (
    <nav
      aria-label={t('label')}
      className="surface-glass hidden w-60 shrink-0 flex-col border-r border-border lg:flex"
    >
      <div className="border-b border-border px-4 py-4">
        <p
          className="text-lg font-bold tracking-tight"
          style={{
            backgroundImage:
              'linear-gradient(100deg, var(--moisture-ink), var(--vpd-ink), var(--humidity-ink))',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            color: 'transparent',
          }}
        >
          {tApp('name')}
        </p>
        <p className="text-xs text-text-muted">{tApp('tagline')}</p>
      </div>

      <ul className="flex flex-1 flex-col gap-1 p-2">
        {navItems.map(({ href, key, icon: Icon, hue }) => {
          const active = isActivePath(pathname, href);
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex items-center gap-3 overflow-hidden rounded-[var(--radius-control)] px-3 py-2 text-sm transition-colors duration-150 ease-out',
                  active
                    ? 'font-semibold'
                    : 'text-text-muted hover:bg-surface-sunk hover:text-text',
                )}
                style={
                  active
                    ? {
                        backgroundImage: `linear-gradient(100deg, var(${hue}-tint), color-mix(in srgb, var(${hue}) 6%, var(--surface)))`,
                        color: `var(${hue}-ink)`,
                      }
                    : undefined
                }
              >
                {active && (
                  <span
                    className="absolute inset-y-1 left-0 w-1 rounded-r-full"
                    style={{ backgroundColor: `var(${hue})` }}
                    aria-hidden
                  />
                )}
                <Icon
                  className="size-4 shrink-0"
                  style={{ color: `var(${hue})` }}
                  aria-hidden
                />
                <span>{t(key)}</span>
              </Link>
            </li>
          );
        })}
      </ul>

      <p className="px-4 pb-4 text-xs leading-relaxed text-text-muted">
        {tApp('institution')}
      </p>
    </nav>
  );
}
