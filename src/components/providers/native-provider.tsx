'use client';

import { App } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTheme } from '@/components/theme/theme-provider';
import { isNative } from '@/lib/native';
import { notifyPreferencesChanged } from '@/lib/preferences';
import { hydrateNativePreferences } from '@/lib/storage';

/**
 * Native shell behaviour.
 *
 * All of it is synchronising React with an external system — the Android
 * activity — which is what an effect is for. On the web every branch is inert.
 */
export function NativeProvider({ children }: { children: React.ReactNode }) {
  const { resolved } = useTheme();
  const queryClient = useQueryClient();

  /*
   * Load stored preferences, then tell the readers to pick them up.
   *
   * Deliberately does NOT gate rendering. An earlier version held the tree back
   * until this resolved, which meant the build-time prerender produced the full
   * shell while the device produced null — a hydration mismatch severe enough
   * that React abandoned reconciliation and mounted a second copy of the entire
   * app below the first. That was the duplicated screen when scrolling.
   *
   * Reading through an external store instead means a late value simply causes
   * a re-render, which is what the store is for.
   */
  useEffect(() => {
    if (!isNative()) return;
    void hydrateNativePreferences().then(notifyPreferencesChanged);
  }, []);

  // Hide the splash only once the app has actually rendered. Hiding on a timer
  // shows an empty shell for whatever is left of it.
  useEffect(() => {
    if (!isNative()) return;
    void SplashScreen.hide().catch(() => undefined);
  }, []);

  // The status bar has to follow the theme, or dark text sits on a dark bar.
  useEffect(() => {
    if (!isNative()) return;
    void StatusBar.setStyle({
      style: resolved === 'dark' ? Style.Dark : Style.Light,
    }).catch(() => undefined);
    void StatusBar.setBackgroundColor({
      color: resolved === 'dark' ? '#141412' : '#FAF9F7',
    }).catch(() => undefined);
  }, [resolved]);

  /**
   * Hardware back follows the navigation stack.
   *
   * Capacitor's default closes the app on every back press, which loses the
   * user's place from anywhere in the app. Here it steps back through history
   * and only exits from the root, which is what Android users expect.
   */
  useEffect(() => {
    if (!isNative()) return;

    const registration = App.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back();
      } else {
        void App.exitApp();
      }
    });

    return () => {
      void registration.then((handle) => handle.remove());
    };
  }, []);

  /**
   * Refetch when the app returns to the foreground.
   *
   * A phone in a pocket for an hour comes back to stale numbers, and
   * `refetchOnWindowFocus` does not fire for an Android resume.
   */
  useEffect(() => {
    if (!isNative()) return;

    const registration = App.addListener('resume', () => {
      void queryClient.invalidateQueries();
    });

    return () => {
      void registration.then((handle) => handle.remove());
    };
  }, [queryClient]);

  return children;
}
