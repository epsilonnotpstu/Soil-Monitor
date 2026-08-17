'use client';

import { useCallback, useSyncExternalStore } from 'react';
import { store } from './storage';

/**
 * Persisted preferences as an external store.
 *
 * Read through `useSyncExternalStore` rather than "read in an effect, then
 * setState": that pattern causes a cascading render on every mount and, more
 * importantly, gets hydration wrong. Here React uses the server snapshot while
 * hydrating and swaps to the real stored value in the same commit, so there is
 * no mismatch and no flash.
 *
 * The store also stays in step across browser tabs via the `storage` event —
 * changing language on one tab updates the others.
 */

const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith('mrittika.')) listener();
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }

  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

/**
 * Tell every reader to re-read the store.
 *
 * Used after native preferences load asynchronously: the values arrive later
 * than first paint, and subscribers must pick them up without the tree being
 * blocked or replaced in the meantime.
 */
export function notifyPreferencesChanged(): void {
  emit();
}

export function setPreference(key: string, value: string): void {
  store.set(key, value);
  emit();
}

/**
 * @param isValid narrows an unknown stored string to the expected union, so a
 * hand-edited or stale localStorage value can never put the UI in an
 * unrepresentable state.
 */
export function usePreference<T extends string>(
  key: string,
  isValid: (value: unknown) => value is T,
  fallback: T,
): [T, (value: T) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => {
      const raw = store.get(key);
      return isValid(raw) ? raw : fallback;
    },
    () => fallback,
  );

  const set = useCallback(
    (next: T) => {
      setPreference(key, next);
    },
    [key],
  );

  return [value, set];
}

/** Tracks the OS colour-scheme preference for the `system` theme option. */
export function useSystemPrefersDark(): boolean {
  return useSyncExternalStore(
    (listener) => {
      const media = window.matchMedia('(prefers-color-scheme: dark)');
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    },
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
    () => false,
  );
}
