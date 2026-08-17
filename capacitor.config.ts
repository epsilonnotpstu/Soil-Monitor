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
    // The app talks to Vercel over HTTPS and to nothing else; there is no
    // reason to permit cleartext.
    allowMixedContent: false,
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
