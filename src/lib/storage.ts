import { Preferences } from '@capacitor/preferences';
import { isNative } from './native';

/**
 * Small synchronous key-value store for user preferences.
 *
 * The interface is synchronous because `usePreference` reads it through
 * `useSyncExternalStore`, which cannot await. Capacitor Preferences is async,
 * so on a device the two are bridged: values are hydrated into memory once at
 * startup and every write goes to both memory and Preferences.
 *
 * Why not just localStorage on Android? It works, but Android can clear a
 * WebView's local storage under storage pressure, and losing the user's chosen
 * language and numerals on a low-storage phone is exactly the sort of small
 * betrayal that makes an app feel unreliable. Preferences is backed by
 * SharedPreferences and survives.
 *
 * Every access is guarded: the static export prerenders these components at
 * build time where `window` does not exist, and a private-mode browser can
 * throw on localStorage access rather than merely returning null.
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

    // Memory is authoritative on native, where it mirrors Preferences.
    if (isNative()) return memory.get(key) ?? null;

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
      /*
       * Written to localStorage on every platform, including native.
       *
       * The entry document that redirects to the stored locale is plain HTML
       * loaded before any Capacitor plugin exists, so localStorage is the only
       * store it can read. Skipping it here meant a device always reopened in
       * the default language however many times the user had switched.
       */
      window.localStorage.setItem(key, value);
    } catch {
      // Preference is kept in memory for this session and simply not persisted.
    }

    if (isNative()) {
      // Fire and forget: memory already holds the value, so a slow or failed
      // write costs durability, never correctness of the current session.
      // SharedPreferences is the durable copy; localStorage above is the one
      // the boot redirect can see.
      void Preferences.set({ key, value }).catch(() => undefined);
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

    if (isNative()) {
      void Preferences.remove({ key }).catch(() => undefined);
    }
  },
};

export const STORAGE_KEYS = {
  theme: 'mrittika.theme',
  locale: 'mrittika.locale',
  numerals: 'mrittika.numerals',
} as const;

/**
 * Load persisted preferences into memory.
 *
 * Called once before the providers mount on native. Until it resolves the store
 * answers with defaults, which is why the app waits for it rather than
 * rendering and then snapping to the stored theme.
 */
export async function hydrateNativePreferences(): Promise<void> {
  if (!isNative()) return;

  await Promise.all(
    Object.values(STORAGE_KEYS).map(async (key) => {
      try {
        const { value } = await Preferences.get({ key });
        if (value === null) return;
        memory.set(key, value);
        // Mirror into localStorage so the boot redirect sees it next launch,
        // even if this value was only ever written by an older build.
        try {
          window.localStorage.setItem(key, value);
        } catch {
          // Not fatal; memory already holds it for this session.
        }
      } catch {
        // A key that cannot be read falls back to its default.
      }
    }),
  );
}

/** Async key-value adapter for the TanStack Query cache persister. */
export const queryCacheStorage = {
  getItem: async (key: string): Promise<string | null> => {
    if (isNative()) {
      const { value } = await Preferences.get({ key });
      return value;
    }
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: async (key: string, value: string): Promise<void> => {
    if (isNative()) {
      await Preferences.set({ key, value });
      return;
    }
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Cache persistence is a convenience; failing to write is not an error.
    }
  },
  removeItem: async (key: string): Promise<void> => {
    if (isNative()) {
      await Preferences.remove({ key });
      return;
    }
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Nothing to do.
    }
  },
};
