# The Android app

Capacitor wrapping a static export of the same UI. App id `bd.edu.pstu.mrittika`,
name **Mrittika**, `webDir: out`.

## Build it

```bash
# 1. Point the app at the deployed API. THIS IS NOT OPTIONAL — see below.
#    In .env.local:
#    NEXT_PUBLIC_API_BASE=https://<your-app>.vercel.app

npm run android:debug     # export + sync + assembleDebug
npm run android:release    # export + sync + assembleRelease (needs signing, below)
npm run cap:open           # open the project in Android Studio
```

The debug APK lands at `android/app/build/outputs/apk/debug/app-debug.apk`.
Install it with `adb install -r <path>`, or copy it to the phone and open it.

### `NEXT_PUBLIC_API_BASE` is the one setting that matters

A static export has no server of its own. With an empty base every request
resolves against `capacitor://localhost` and fails, producing an app that looks
correct and can fetch nothing.

Rather than leaving that as a mysteriously empty dashboard, the app detects it at
runtime and shows a red banner saying the build has no API address. If you see
that banner, the APK was built without the variable set — rebuild, do not debug
the network.

For testing against a dev server on the same network, `NEXT_PUBLIC_API_BASE`
can point at your machine: `http://192.168.0.121:3000`. Note that
`allowMixedContent` is off, so plain HTTP works only because that is the
WebView's own origin scheme, not a mixed-content upgrade — for anything shipped,
use HTTPS.

## What the native shell adds

| Behaviour | Where | Note |
|---|---|---|
| Query cache persisted | `components/providers/query-provider.tsx` | Survives relaunch for 7 days, so opening without a network shows the last readings |
| Offline banner with cache age | `components/shell/offline-banner.tsx` | Stale data presented as current is worse than none, so the age is always stated |
| Preferences in SharedPreferences | `lib/storage.ts` | Android can clear a WebView's localStorage under storage pressure; language and theme survive it |
| Hardware back follows history | `components/providers/native-provider.tsx` | Capacitor's default closes the app from anywhere; this steps back and exits only from the root |
| Refetch on resume | same | `refetchOnWindowFocus` does not fire for an Android resume |
| Status bar follows theme | same | Otherwise dark text sits on a dark bar |
| Pull to refresh | `components/shell/pull-to-refresh.tsx` | Only when already scrolled to the top, so it never fights a normal scroll |
| Safe-area insets | header and bottom tabs | `env(safe-area-inset-*)` for notch and gesture bar |
| Export via share sheet | `lib/native-download.ts` | See below |

### Downloads do not work the way they do in a browser

A plain `<a download>` silently does nothing inside the WebView — there is no
download manager behind it. On a device the export tap is intercepted, the bytes
are fetched, written to the app's Documents directory with `@capacitor/filesystem`,
and handed to the system share sheet. The web path is untouched, because a plain
link streams the response instead of holding it in memory.

## Icons and splash

Both are generated from one source: `assets/icon.svg`. `assets/icon-foreground.svg`
is the same mark inset to the adaptive-icon safe zone, since Android may mask the
outer third into a circle, squircle or rounded square depending on the launcher.

```bash
# Regenerate after editing the SVG (rsvg-convert from librsvg):
rsvg-convert -w 1024 -h 1024 assets/icon.svg -o assets/icon.png
# then the per-density loops in the Phase 7 commit, or use
# npx @capacitor/assets generate --android  (needs a working sharp build)
```

`@capacitor/assets` is the tidier route but its `sharp` dependency failed to
build on this machine, so the densities were produced with `rsvg-convert`
directly.

## Release signing

The keystore is **not** in this repository and must not be — `*.keystore` and
`*.jks` are gitignored.

```bash
keytool -genkey -v -keystore mrittika-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000 -alias mrittika
```

Keep the file and both passwords somewhere you will still have them in two
years; losing them means never being able to update an app already installed
from the same signing identity.

Then create `android/keystore.properties` (already gitignored via
`local.properties`? **no** — add it):

```properties
storeFile=/absolute/path/to/mrittika-release.jks
storePassword=…
keyAlias=mrittika
keyPassword=…
```

and reference it from `android/app/build.gradle`:

```gradle
def keystorePropertiesFile = rootProject.file("keystore.properties")
def keystoreProperties = new Properties()
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(new FileInputStream(keystorePropertiesFile))
}

android {
    signingConfigs {
        release {
            storeFile file(keystoreProperties['storeFile'])
            storePassword keystoreProperties['storePassword']
            keyAlias keystoreProperties['keyAlias']
            keyPassword keystoreProperties['keyPassword']
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release
            minifyEnabled false
        }
    }
}
```

Add `keystore.properties` to `android/.gitignore` before the first release
build. Then `npm run android:release`.

## Two WebView behaviours that are not obvious

### Directory URLs do not resolve to index.html

Capacitor's asset server does not do what a web server does: a request for
`/bn/settings/` is **not** resolved to `/bn/settings/index.html`. It serves the
root document instead. Because every route in this app lives under a locale
prefix and `trailingSlash` is on, that affects every hard load of a deep link —
in-app navigation is fine, since the Next router never re-requests the document.

`scripts/write-export-entry.ts` handles it: a path ending in `/` is redirected to
that path plus `index.html`. It also keeps a guard against redirecting from a
path that already carries a locale, so a serving fault shows as a blank screen —
diagnosable — rather than as an endless redirect, which is not.

This was found by running the APK, not by reading the code. The first symptom was
`https://localhost/bn/bn/bn/bn/...` in logcat.

### `prefers-color-scheme` reports light regardless of the device

The Android WebView answers `light` to `matchMedia('(prefers-color-scheme: dark)')`
even when the phone is in dark mode, unless algorithmic darkening is enabled on
the WebView. So the **System** theme option resolves to light on a device.

Light and Dark chosen explicitly in Settings both work and persist. Fixing System
means adding `androidx.webkit` and calling
`WebSettingsCompat.setAlgorithmicDarkeningAllowed(webView, true)` in
`MainActivity`; that has not been done.

## Verified on this machine

- Debug APK builds: `android/app/build/outputs/apk/debug/app-debug.apk`, ~5.9 MB
- 134 web assets bundled, both locales present
- **No `api` directory in the bundle** — the export excludes route handlers, and
  this is the check to repeat if `next.config.ts` is ever touched
- App id and name correct in `assets/capacitor.config.json`

## Verified on a device

Installed on a connected Redmi (`veux`, Android 13) over adb and driven through
the WebView debugging socket:

- Cold start after `pm clear` opens `/bn/index.html` — Bengali by default
- Real data loads: 54 API calls to the LAN dev server, all 200
- Bengali UI renders correctly, including the bottom tab bar and the metric cards
- Deep routes render after the directory-URL fix (`/en/compare/`, `/bn/settings/`)
- No renderer crashes and no JavaScript errors in logcat
- Preferences persist to `shared_prefs/CapacitorStorage.xml`, and the query cache
  with them

## Still not verified

- The offline banner with the network actually off
- The share sheet appearing for a CSV or XLSX export
- Pull-to-refresh as a gesture (the code path is exercised, the gesture is not)
- Any release-signed build
