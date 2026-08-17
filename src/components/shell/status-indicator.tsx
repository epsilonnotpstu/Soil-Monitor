'use client';

import { useTranslations } from 'next-intl';
import { useHealth } from '@/hooks/use-health';
import { useFormat } from '@/hooks/use-format';
import { ApiClientError } from '@/lib/api-client';
import { freshnessFromAge } from '@/lib/freshness';
import { cn } from '@/lib/utils';

type Tone = 'neutral' | 'ok' | 'warn' | 'danger';

const dotClass: Record<Tone, string> = {
  neutral: 'bg-text-muted',
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
};

/**
 * Header status.
 *
 * Distinguishes four situations that look identical if collapsed into "offline"
 * but call for completely different actions: the check is still running, the
 * node is writing, the node has not written recently, and the app cannot reach
 * the sheet at all. The last case also separates "not configured" from "Google
 * is unreachable", because only one of those is fixable by the operator.
 */
export function StatusIndicator({ className }: { className?: string }) {
  const t = useTranslations('status');
  const tErrors = useTranslations('errors');
  const format = useFormat();
  const { data, error, isPending } = useHealth();

  let tone: Tone = 'neutral';
  let label = t('checking');
  let detail: string | null = null;

  if (error) {
    const code = error instanceof ApiClientError ? error.code : 'INTERNAL';
    tone = code === 'NOT_CONFIGURED' ? 'neutral' : 'danger';
    label = code === 'NOT_CONFIGURED' ? t('notConfigured') : t('offline');
    detail =
      code === 'NOT_CONFIGURED'
        ? t('notConfiguredExplanation')
        : tErrors(code === 'NETWORK' ? 'NETWORK' : code);
  } else if (!isPending && data) {
    const freshness = freshnessFromAge(data.lastWriteAgeSeconds);
    if (freshness === 'never') {
      tone = 'warn';
      label = t('never');
    } else if (freshness === 'stale') {
      tone = 'warn';
      label = t('stale');
      detail = t('staleExplanation', {
        age: format.duration(data.lastWriteAgeSeconds ?? 0),
      });
    } else {
      tone = 'ok';
      label = t('live');
      detail = `${t('lastWrite')} · ${format.age(data.lastWriteAgeSeconds ?? 0)}`;
    }
  }

  return (
    <div
      className={cn('flex items-center gap-2', className)}
      role="status"
      aria-live="polite"
      aria-label={t('label')}
      title={detail ?? label}
    >
      <span
        className={cn('size-2 shrink-0 rounded-full', dotClass[tone])}
        aria-hidden
      />
      <span className="text-xs text-text-muted">{label}</span>
      {detail && (
        <span className="hidden text-xs text-text-muted/70 lg:inline">
          {detail}
        </span>
      )}
    </div>
  );
}
