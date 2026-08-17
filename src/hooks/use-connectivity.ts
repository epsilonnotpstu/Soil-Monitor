'use client';

import { useSyncExternalStore } from 'react';

/**
 * Whether the browser believes it is online.
 *
 * `navigator.onLine` is a weak signal — it reports link state, not whether
 * anything is reachable — so it is used only to explain a failure that has
 * already happened, never to decide whether to attempt a request. A device on a
 * hotspot with no upstream connection reports online, which is precisely the
 * situation this node is used in.
 */
function subscribe(listener: () => void): () => void {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

export function useIsOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    // Assumed online during server rendering, so the banner never flashes on a
    // page that is about to fetch successfully.
    () => true,
  );
}
