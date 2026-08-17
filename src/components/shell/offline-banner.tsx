'use client';

import { useIsRestoring, useQueryClient } from '@tanstack/react-query';
import { CloudOff, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useFormat } from '@/hooks/use-format';
import { useIsOnline } from '@/hooks/use-connectivity';
import { ageSeconds, useNow } from '@/hooks/use-now';
import { apiBaseMissing } from '@/lib/native';

/**
 * The banner that makes cached data honest.
 *
 * Showing the last known readings when there is no network is only defensible
 * if the age of that cache is unmistakable. A dashboard presenting two-day-old
 * numbers as current is worse than one showing nothing — the same rule the
 * metric cards follow, applied to the whole app.
 *
 * Also carries the misconfiguration case: an Android build made without
 * NEXT_PUBLIC_API_BASE can fetch nothing at all, and would otherwise look like
 * an app with no data rather than an app that was built wrong.
 */
export function OfflineBanner() {
  const t = useTranslations('offline');
  const format = useFormat();
  const online = useIsOnline();
  const now = useNow();
  const queryClient = useQueryClient();
  const isRestoring = useIsRestoring();

  /**
   * Newest successful fetch anywhere in the cache.
   *
   * Deliberately not memoised: it must reflect the cache as it stands on every
   * render, and the render is already driven by the ticking clock and by
   * connectivity changes. Memoising it against a dependency list would freeze
   * the age at whatever it was when the deps last changed.
   */
  const lastUpdatedAt = (() => {
    if (isRestoring) return null;
    let newest = 0;
    for (const query of queryClient.getQueryCache().getAll()) {
      const at = query.state.dataUpdatedAt;
      if (at > newest) newest = at;
    }
    return newest === 0 ? null : newest;
  })();

  if (apiBaseMissing()) {
    return (
      <div
        role="alert"
        className="flex items-start gap-2 border-b border-border bg-danger-soft px-4 py-2 text-xs text-text"
      >
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
        <span>{t('apiBaseMissing')}</span>
      </div>
    );
  }

  if (online) return null;

  const age =
    lastUpdatedAt === null
      ? null
      : ageSeconds(now, new Date(lastUpdatedAt).toISOString());

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-start gap-2 border-b border-border bg-warn-soft px-4 py-2 text-xs text-text"
    >
      <CloudOff className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
      <span>
        {age === null
          ? t('offlineNoCache')
          : t('offlineWithCache', { age: format.duration(age) })}
      </span>
    </div>
  );
}
