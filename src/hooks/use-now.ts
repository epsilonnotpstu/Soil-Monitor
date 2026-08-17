'use client';

import { useSyncExternalStore } from 'react';

/**
 * A shared, ticking clock.
 *
 * Calling `Date.now()` during render is impure: the value changes between
 * renders for no reason React can see, and more practically it means "2 minutes
 * ago" stays frozen at two minutes until something else happens to re-render
 * the card. Reading the clock as an external store fixes both — every relative
 * timestamp on screen ages on its own.
 *
 * One interval is shared by every subscriber and is torn down when the last one
 * unsubscribes, so seven metric cards cost one timer rather than seven.
 *
 * The tick is 5 s. Relative ages are rendered in whole seconds at the finest, so
 * a faster tick would re-render the tree without changing a single character on
 * screen. The refresh countdown, which genuinely needs 1 s resolution, keeps its
 * own timer.
 */
const TICK_MS = 5_000;

const listeners = new Set<() => void>();
let current = Date.now();
let timer: ReturnType<typeof setInterval> | null = null;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  timer ??= setInterval(() => {
    current = Date.now();
    for (const l of listeners) l();
  }, TICK_MS);

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

/**
 * Current time in milliseconds, or `null` during server rendering.
 *
 * Null rather than a build-time constant: a static export is prerendered hours
 * or days before it is opened, so an age computed against build time would be
 * wrong by exactly that much. Callers render nothing for the age until
 * hydration, which is brief and honest.
 */
export function useNow(): number | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
}

/** Seconds since `iso`, or null when either side is unknown. */
export function ageSeconds(
  now: number | null,
  iso: string | null | undefined,
): number | null {
  if (now === null || !iso) return null;
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return null;
  return Math.max(0, Math.round((now - parsed) / 1000));
}
