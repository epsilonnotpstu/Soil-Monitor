'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';

/**
 * A failure the user can act on.
 *
 * The distinction between "not configured", "token rejected" and "cannot reach
 * Google" is preserved all the way to the screen, because they call for
 * completely different responses and collapsing them into "something went
 * wrong" wastes the reader's time.
 *
 * Retry is only offered where retrying can actually help — asking again with a
 * rejected token will fail identically.
 */
export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const t = useTranslations('errors');
  const tCommon = useTranslations('common');

  const code =
    error instanceof ApiClientError ? error.code : ('INTERNAL' as const);
  const retryable =
    code !== 'UNAUTHORISED' &&
    code !== 'NOT_CONFIGURED' &&
    code !== 'BAD_REQUEST';

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-border bg-danger-soft p-4',
        className,
      )}
    >
      <div>
        <p className="text-sm font-semibold text-text">{t('title')}</p>
        <p className="mt-1 text-sm text-text-muted">{t(code)}</p>
      </div>
      {retryable && onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          {tCommon('retry')}
        </Button>
      )}
    </div>
  );
}
