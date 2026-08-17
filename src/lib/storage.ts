/**
 * Small synchronous key-value store for user preferences.
 *
 * Backed by localStorage on the web. Phase 7 swaps the implementation for
 * Capacitor Preferences on Android by replacing `store` here — call sites use
 * the interface, so nothing else changes.
 *
 * Every access is guarded: the static export prerenders these components at
 * build time where `window` does not exist, and a private-mode browser can throw
 * on localStorage access rather than merely returning null.
 */

export interface PreferenceStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

const memory = new Map<string, string>();

export const store: PreferenceStore = {
  get(key) {
    if (typeof window === 'undefined') return memory.get(key) ?? null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memory.get(key) ?? null;
    }
  },
  set(key, value) {
    memory.set(key, value);
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Preference is kept in memory for this session and simply not persisted.
    }
  },
  remove(key) {
    memory.delete(key);
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Nothing to do.
    }
  },
};

export const STORAGE_KEYS = {
  theme: 'mrittika.theme',
  locale: 'mrittika.locale',
  numerals: 'mrittika.numerals',
} as const;
