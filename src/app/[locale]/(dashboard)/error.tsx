'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

/**
 * Route-level fallback.
 *
 * The last line of defence, below the per-panel boundaries: if a whole route
 * fails to render, this keeps the shell and offers a way back rather than
 * showing a blank page or a stack trace.
 *
 * `reset()` re-renders the segment. Data errors are handled closer to where
 * they happen, so anything reaching here is a genuine render fault worth
 * reporting rather than retrying forever.
 */
export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('errors');
  const tCommon = useTranslations('common');

  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-border bg-danger-soft p-6"
    >
      <div>
        <p className="text-sm font-semibold text-text">{t('title')}</p>
        <p className="mt-1 text-sm text-text-muted">{t('routeFailed')}</p>
        {error.digest && (
          <p className="numeric mt-2 text-xs text-text-muted">
            {error.digest}
          </p>
        )}
      </div>
      <Button variant="outline" size="sm" onClick={reset}>
        {tCommon('retry')}
      </Button>
    </div>
  );
}
