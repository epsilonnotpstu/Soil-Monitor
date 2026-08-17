# The Android app

> The Capacitor project itself lands in Phase 7. This document records the
> decisions the web build has **already** made on its behalf, because getting
> them wrong later would mean rewriting every page.

## Why the web build already cares

The Android app is a Capacitor wrapper around a static export of the same UI.
`output: 'export'` cannot run route handlers, which forces three things from the
first commit:

1. **All data fetching is client-side.** No server component ever reads the
   sheet. A server component would work on the web and render an empty page on a
   device.
2. **API routes are excluded from the export.** They are named `route.api.ts`,
   and `next.config.ts` drops `api.ts` from `pageExtensions` when
   `MOBILE_BUILD=1`. `npm run build:mobile` produces no `out/api` directory —
   that absence is the thing to check if the config is ever touched.
3. **Every request goes through `src/lib/api-client.ts`**, which prefixes
   `NEXT_PUBLIC_API_BASE`. The web build leaves it empty; the Android build sets
   it to the deployed Vercel origin.

## Building the export

```bash
npm run build:mobile     # writes out/ and then out/index.html
```

`scripts/write-export-entry.ts` writes `out/index.html`. Every route lives under
a locale prefix, so `/` has nothing to render — fine on the web where
`redirects()` handles it, fatal in a WebView that opens the webDir root. The
entry document is plain HTML that reads the stored language preference and
redirects to `/bn/` or `/en/`.

Before building for a device, set the API base:

```
NEXT_PUBLIC_API_BASE=https://<your-app>.vercel.app
```

Without it the Android build calls relative URLs against `capacitor://localhost`
and every request fails.

## Planned configuration

| Setting | Value |
|---|---|
| App id | `bd.edu.pstu.mrittika` |
| App name | Mrittika |
| webDir | `out` |

## Phase 7 checklist

- [ ] `npx cap add android`, `webDir: 'out'`
- [ ] Persist the TanStack Query cache to Capacitor Preferences
- [ ] Swap `src/lib/storage.ts` to Capacitor Preferences (the interface is
      already in place, so nothing else changes)
- [ ] Offline banner stating the **age** of the cached data, not just "offline"
- [ ] Pull-to-refresh
- [ ] Safe-area insets — the bottom tab bar already carries
      `pb-[env(safe-area-inset-bottom)]`
- [ ] Splash screen and adaptive icon from one source SVG
- [ ] Hardware back follows the navigation stack instead of closing the app
- [ ] `capacitor://localhost` confirmed in the CORS allowlist (already added)
- [ ] Release signing and keystore handling documented here

## Signing

The release keystore is generated and held by the project owner and is **not**
committed — `*.keystore` and `*.jks` are gitignored. The signing procedure is
documented in Phase 7 once the Gradle project exists.
