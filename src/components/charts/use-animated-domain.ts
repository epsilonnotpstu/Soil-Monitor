'use client';

import { useEffect, useRef, useState } from 'react';

export type Domain = readonly [number, number];

/**
 * Interpolates a Y-axis domain instead of cutting to it.
 *
 * When the range selector changes, watching the scale stretch tells the reader
 * the axis changed. A hard cut hides that, and a chart whose axis silently
 * rescaled invites reading two different pictures as if they were comparable.
 *
 * Recharts animates line geometry but snaps axis domains, so this drives the
 * `domain` prop from a requestAnimationFrame loop. That means a re-render per
 * frame for the duration, which is why it is gated: above `maxPoints` the
 * domain snaps rather than risking a janky animation on a heavy chart. Snapping
 * loses a cue, never information.
 */
const DURATION_MS = 500;

export function useAnimatedDomain(
  target: Domain | null,
  options: { enabled: boolean } = { enabled: true },
): Domain | null {
  const [current, setCurrent] = useState<Domain | null>(target);
  const previous = useRef<Domain | null>(target);
  const { enabled } = options;

  const targetMin = target?.[0] ?? null;
  const targetMax = target?.[1] ?? null;

  useEffect(() => {
    if (targetMin === null || targetMax === null) {
      previous.current = null;
      // Deferred to a frame so no state is set synchronously in the effect body.
      const raf = requestAnimationFrame(() => setCurrent(null));
      return () => cancelAnimationFrame(raf);
    }

    const to: Domain = [targetMin, targetMax];
    const from = previous.current;
    const duration = enabled && from ? DURATION_MS : 0;
    const start = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const t = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
      // ease-out cubic: fast departure, gentle settle, matching the chart
      // draw-on so the two read as one movement.
      const eased = 1 - (1 - t) ** 3;

      const value: Domain = from
        ? [
            from[0] + (to[0] - from[0]) * eased,
            from[1] + (to[1] - from[1]) * eased,
          ]
        : to;

      setCurrent(value);

      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        previous.current = to;
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [targetMin, targetMax, enabled]);

  return current;
}
