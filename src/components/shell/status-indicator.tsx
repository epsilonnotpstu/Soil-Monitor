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
 * The pill carries the tone as a tint as well as a dot. Colour here *is* a
 * verdict — unlike a metric hue, which only names a sensor — so it uses the
 * status tokens rather than any metric's hue.
 */
const pillClass: Record<Tone, string> = {
  neutral: 'border-border bg-surface-sunk text-text-muted',
  ok: 'border-ok-line bg-ok-tint text-ok-ink',
  warn: 'border-warn-line bg-warn-tint text-warn-ink',
  danger: 'border-danger-line bg-danger-tint text-danger-ink',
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
        className={cn(
          'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5',
          pillClass[tone],
        )}
      >
        <span
          className={cn('size-1.5 shrink-0 rounded-full', dotClass[tone])}
          aria-hidden
        />
        <span className="text-xs font-medium">{label}</span>
      </span>
      {detail && (
        <span className="hidden text-xs text-text-muted lg:inline">
          {detail}
        </span>
      )}
    </div>
  );
}
