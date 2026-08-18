'use client';

import { Pause, Play, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useFormat } from '@/hooks/use-format';
import { REFRESH_INTERVAL_MS } from '@/hooks/use-readings';
import { cn } from '@/lib/utils';

/**
 * Auto-refresh with a visible countdown.
 *
 * The countdown exists so the number on screen is never ambiguous about its own
 * age: you can always see how long ago it was fetched and when it will be asked
 * for again. Pausing matters during a lab session, when someone is reading a
 * value off the screen and does not want it moving under them.
 */
export function RefreshControl({
  paused,
  onPausedChange,
  dataUpdatedAt,
  isFetching,
  onRefresh,
}: {
  paused: boolean;
  onPausedChange: (paused: boolean) => void;
  dataUpdatedAt: number;
  isFetching: boolean;
  onRefresh: () => void;
}) {
  const t = useTranslations('refresh');
  const format = useFormat();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [paused]);

  const secondsLeft = Math.max(
    0,
    Math.ceil((dataUpdatedAt + REFRESH_INTERVAL_MS - now) / 1000),
  );

  return (
    <div className="flex items-center gap-1">
      <span
        className="numeric hidden min-w-14 text-right text-xs text-text-muted sm:inline"
        aria-live="off"
      >
        {paused
          ? t('paused')
          : t('nextIn', { seconds: format.number(secondsLeft) })}
      </span>

      <Button
        variant="ghost"
        size="icon"
        onClick={onRefresh}
        disabled={isFetching}
        aria-label={t('refreshNow')}
        title={t('refreshNow')}
      >
        <RefreshCw
          className={cn('text-accent', isFetching && 'animate-spin')}
          aria-hidden
        />
      </Button>

      <Button
        variant="ghost"
        size="icon"
        onClick={() => onPausedChange(!paused)}
        aria-label={paused ? t('resume') : t('pause')}
        title={paused ? t('resume') : t('pause')}
      >
        {paused ? <Play aria-hidden /> : <Pause aria-hidden />}
      </Button>
    </div>
  );
}
