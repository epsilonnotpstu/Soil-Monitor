'use client';

import { createContext, use, useMemo } from 'react';
import { usePreference } from '@/lib/preferences';
import { STORAGE_KEYS } from '@/lib/storage';
import {
  isTdsScaleSetting,
  resolvedTdsScale,
  type TdsScale,
  type TdsScaleSetting,
} from '@/lib/units';

/**
 * User preferences that are not routing state.
 *
 * Deliberately not a state management library: the app's other state is either
 * server data (TanStack Query) or view state that belongs in the URL so a view
 * can be shared.
 *
 * The TDS scale is not a display preference — it is a fact about the physical
 * meter, and getting it wrong puts a 40% error into every TDS figure. It lives
 * here because it is per-user, persisted and needed everywhere, and it defaults
 * to `unconfirmed` so nothing scale-dependent renders until somebody has
 * actually checked the instrument.
 */
type SettingsContextValue = {
  tdsScaleSetting: TdsScaleSetting;
  setTdsScaleSetting: (setting: TdsScaleSetting) => void;
  /** The scale to compute with, or null while it is unconfirmed. */
  tdsScale: TdsScale | null;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [tdsScaleSetting, setTdsScaleSetting] = usePreference(
    STORAGE_KEYS.tdsScale,
    isTdsScaleSetting,
    'unconfirmed',
  );

  const value = useMemo(
    () => ({
      tdsScaleSetting,
      setTdsScaleSetting,
      tdsScale: resolvedTdsScale(tdsScaleSetting),
    }),
    [tdsScaleSetting, setTdsScaleSetting],
  );

  return <SettingsContext value={value}>{children}</SettingsContext>;
}

export function useSettings(): SettingsContextValue {
  const context = use(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used inside SettingsProvider');
  }
  return context;
}
