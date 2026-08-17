'use client';

import { useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import { RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { isNative } from '@/lib/native';
import { cn } from '@/lib/utils';

/**
 * Pull-to-refresh for the Android shell.
 *
 * Only active on a device and only when the scroll container is already at the
 * top, so it never fights a normal scroll. The gesture is a convenience — the
 * refresh control in the header does the same thing — so it stays deliberately
 * conservative rather than intercepting touches it might not own.
 */
const TRIGGER_DISTANCE = 72;
const MAX_PULL = 110;

export function PullToRefresh({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const reduceMotion = useReducedMotion();
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef<number | null>(null);

  useEffect(() => {
    if (!isNative()) return;

    function atTop(): boolean {
      return window.scrollY <= 0;
    }

    function onTouchStart(event: TouchEvent) {
      startY.current = atTop() ? (event.touches[0]?.clientY ?? null) : null;
    }

    function onTouchMove(event: TouchEvent) {
      if (startY.current === null || refreshing) return;
      const y = event.touches[0]?.clientY;
      if (y === undefined) return;

      const distance = y - startY.current;
      if (distance <= 0) {
        setPull(0);
        return;
      }

      // Resisted, so the sheet does not track the finger one-to-one and the
      // gesture feels like it is pulling against something.
      setPull(Math.min(MAX_PULL, distance * 0.45));
    }

    function onTouchEnd() {
      const shouldRefresh = pull >= TRIGGER_DISTANCE;
      startY.current = null;
      setPull(0);

      if (!shouldRefresh || refreshing) return;

      setRefreshing(true);
      void queryClient
        .invalidateQueries()
        .finally(() => setRefreshing(false));
    }

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd);

    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [pull, refreshing, queryClient]);

  const active = pull > 0 || refreshing;

  return (
    <>
      {active && (
        <motion.div
          className="pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center pt-[env(safe-area-inset-top)]"
          initial={false}
          animate={{ y: refreshing ? TRIGGER_DISTANCE * 0.6 : pull }}
          transition={
            reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 400, damping: 34 }
          }
          aria-hidden
        >
          <span className="rounded-full border border-border bg-surface p-2 shadow-popover">
            <RefreshCw
              className={cn(
                'size-4 text-text-muted',
                refreshing && 'animate-spin',
              )}
            />
          </span>
        </motion.div>
      )}
      {children}
    </>
  );
}
