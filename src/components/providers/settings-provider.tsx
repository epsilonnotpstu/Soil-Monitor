'use client';

import { createContext, use, useMemo } from 'react';
import { isNumerals, type Numerals } from '@/lib/format';
import { usePreference } from '@/lib/preferences';
import { STORAGE_KEYS } from '@/lib/storage';

/**
 * User display preferences that are not routing state.
 *
 * Deliberately not a state management library: this is one value, and the app's
 * other state is either server data (TanStack Query) or view state that belongs
 * in the URL so a view can be shared.
 */
type SettingsContextValue = {
  numerals: Numerals;
  setNumerals: (numerals: Numerals) => void;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [numerals, setNumerals] = usePreference(
    STORAGE_KEYS.numerals,
    isNumerals,
    'western',
  );

  const value = useMemo(
    () => ({ numerals, setNumerals }),
    [numerals, setNumerals],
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
