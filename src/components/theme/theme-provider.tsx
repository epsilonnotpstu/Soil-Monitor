'use client';

import { createContext, use, useEffect, useMemo } from 'react';
import { usePreference, useSystemPrefersDark } from '@/lib/preferences';
import { STORAGE_KEYS } from '@/lib/storage';

export const THEMES = ['light', 'dark', 'system'] as const;
export type Theme = (typeof THEMES)[number];

export function isTheme(value: unknown): value is Theme {
  return (
    typeof value === 'string' && (THEMES as readonly string[]).includes(value)
  );
}

type ThemeContextValue = {
  theme: Theme;
  /** The theme actually in effect once `system` is resolved. */
  resolved: 'light' | 'dark';
  setTheme: (theme: Theme) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = usePreference(
    STORAGE_KEYS.theme,
    isTheme,
    'system',
  );
  const systemPrefersDark = useSystemPrefersDark();

  const resolved: 'light' | 'dark' =
    theme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : theme;

  // Writing the class onto <html> is synchronising an external system with
  // React state, which is what an effect is for. The inline head script has
  // already applied the same class before first paint, so this is a no-op on
  // load and only does work when the user changes the setting.
  useEffect(() => {
    // Class only — narrowing `color-scheme` here would let Android's
    // algorithmic darkening invert our light theme. See globals.css.
    document.documentElement.classList.toggle('dark', resolved === 'dark');
  }, [resolved]);

  const value = useMemo(
    () => ({ theme, resolved, setTheme }),
    [theme, resolved, setTheme],
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme(): ThemeContextValue {
  const context = use(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return context;
}
