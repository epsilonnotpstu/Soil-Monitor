'use client';

import { useEffect, useState } from 'react';
import { isNative } from '@/lib/native';
import { hydrateNativePreferences } from '@/lib/storage';

/**
 * Loads persisted preferences before the themed tree renders.
 *
 * On native the preference store is backed by SharedPreferences, which can only
 * be read asynchronously, so without this the app mounts with default theme and
 * numerals and then snaps to the stored ones a frame later. On the web there is
 * nothing to wait for and this renders straight through.
 *
 * The gate renders nothing rather than a spinner: the splash screen is still up
 * at this point, and hydration takes a single async round trip.
 */
export function PreferencesGate({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(() => !isNative());

  useEffect(() => {
    if (ready) return;
    let cancelled = false;

    void hydrateNativePreferences().finally(() => {
      if (!cancelled) setReady(true);
    });

    return () => {
      cancelled = true;
    };
  }, [ready]);

  if (!ready) return null;
  return children;
}
