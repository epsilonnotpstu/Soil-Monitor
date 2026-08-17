import { Capacitor } from '@capacitor/core';

/**
 * Native platform detection and the consequences of it.
 *
 * Kept in one module so no component has to reason about whether it is inside a
 * WebView. `Capacitor.isNativePlatform()` is safe to call in a browser: the
 * package ships a web implementation that answers false.
 */

export function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function platform(): string {
  try {
    return Capacitor.getPlatform();
  } catch {
    return 'web';
  }
}

/**
 * Whether the app can actually reach its API.
 *
 * A static export has no server of its own, so on a device every relative URL
 * resolves against `capacitor://localhost` and fails. Building without
 * NEXT_PUBLIC_API_BASE produces an app that looks fine and can fetch nothing,
 * which is worth saying out loud rather than leaving as an empty dashboard.
 */
export function apiBaseMissing(): boolean {
  return isNative() && (process.env.NEXT_PUBLIC_API_BASE ?? '') === '';
}
