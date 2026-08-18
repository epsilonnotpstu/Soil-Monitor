'use client';

import { usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { hueForPath } from './nav-items';

/**
 * One page title treatment, used everywhere.
 *
 * The title carries the hue of the section it belongs to, matched to the same
 * hue in the sidebar and the tab bar, so arriving on a page confirms where you
 * are before you have read the word. The rule beneath it is the same device the
 * cards use.
 *
 * No fixed height on anything here: a title wraps to two lines on a phone and
 * a pinned height would clip it.
 */
export function PageHeader({
  title,
  subtitle,
  actions,
  className,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  const hue = hueForPath(usePathname());

  return (
    <div className={cn('mb-6 flex flex-col gap-3', className)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1
            className="text-xl font-bold tracking-tight"
            style={{
              backgroundImage: `linear-gradient(100deg, var(${hue}-ink), color-mix(in srgb, var(${hue}) 55%, var(--text)))`,
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-sm text-text-muted">{subtitle}</p>
          )}
        </div>
        {actions && (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        )}
      </div>

      <span
        className="h-1 w-16 rounded-full"
        style={{
          backgroundImage: `linear-gradient(90deg, var(${hue}), color-mix(in srgb, var(${hue}) 25%, transparent))`,
        }}
        aria-hidden
      />
    </div>
  );
}
