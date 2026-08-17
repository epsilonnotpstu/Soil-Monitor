import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Capacitor wraps the static export in `out/`.
 *
 * Produce it with `npm run build:mobile`, which also writes `out/index.html` —
 * every route lives under a locale prefix, so the WebView would otherwise open
 * the webDir root and find no document at all.
 *
 * NEXT_PUBLIC_API_BASE must be set to the deployed origin before building for a
 * device. The export has no server of its own, so with an empty base every
 * request resolves against capacitor://localhost and fails. The app says so at
 * runtime rather than showing an empty dashboard.
 */
const config: CapacitorConfig = {
  appId: 'bd.edu.pstu.mrittika',
  appName: 'Mrittika',
  webDir: 'out',

  android: {
    /*
     * The WebView is served over https://localhost, so a request to a plain
     * http:// dev server counts as mixed content and is blocked.
     *
     * Off by default: the shipped app talks to Vercel over HTTPS and has no
     * reason to permit it. Set CAP_ALLOW_CLEARTEXT=1 when building a debug APK
     * that must reach `npm run dev` on the LAN — the matching cleartext
     * permission lives in android/app/src/debug, so it cannot leak into a
     * release build either way.
     */
    allowMixedContent: process.env.CAP_ALLOW_CLEARTEXT === '1',
  },

  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      backgroundColor: '#FAF9F7',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
  },
};

export default config;
