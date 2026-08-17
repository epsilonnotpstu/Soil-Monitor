# Deploying Mrittika

Do these in order. Steps 1–3 are prerequisites; the app will run without them but
will not be able to reach any data.

---

## 1. Rotate the token (do this first)

`API_TOKEN` was committed to a **public** repository as
`CHANGE_ME_TO_A_LONG_RANDOM_STRING` and has never been changed. Anyone who finds
the repository can read the study's data and append reference rows.

Generate a new one:

```bash
openssl rand -hex 32
```

Hex rather than base64 — no `+` or `=` to worry about in a query string.

Removing the value from the working tree does not remove it from git history or
from anyone's existing clone. **Setting a new one is the fix that matters**; it
makes the exposed value worthless. Purging history afterwards is optional
cleanup.

---

## 2. Move the Apps Script config into Script Properties

The script must stop holding secrets in its source.

1. Open the spreadsheet → **Extensions → Apps Script**
2. **Project Settings → Script Properties → Add script property**

   | Property | Value |
   |---|---|
   | `SHEET_ID` | `1k5mwH83MZd-_xiRCgmg6B0J-04ONYAoAkf-_qlb6lWg` |
   | `API_TOKEN` | the new token from step 1 |

3. Replace the editor's contents with `apps-script/Code.gs` from this repository
4. Run `setupSheets` once and approve the permissions — this creates the
   `Calibration_Runs` tab
5. **Deploy → Manage deployments → (pencil) → Version: New version → Deploy**

Saving alone does nothing; the old code keeps serving. Keep the *same*
deployment so the `/exec` URL does not change — the firmware depends on it.

**Then verify the firmware still writes.** Open in a browser:

```
<exec-url>?loc=TEST&moistraw=500&moist=25.5&soilT=29.1&airT=33&rh=70
```

Expect `OK` and a new row. The write path takes no token and must keep working.

---

## 3. Deploy to Vercel

### Push first

```bash
git push -u origin feat/phase-8-polish
```

Nine branches exist, one per phase. Merge them into `main` in order, or push the
final branch and set it as the production branch.

### Import the project

1. [vercel.com/new](https://vercel.com/new) → **Import Git Repository** →
   `epsilonnotpstu/Soil-Monitor`
2. Framework preset is detected as **Next.js**. Leave build command, output
   directory and install command alone.
3. **Do not deploy yet** — add the environment variables first, or the first
   build will produce an app that cannot fetch.

### Environment variables

**Settings → Environment Variables.** Add each to **Production** *and*
**Preview**:

| Name | Value | Notes |
|---|---|---|
| `APPS_SCRIPT_URL` | `https://script.google.com/macros/s/AKfycbxe…/exec` | Server only |
| `APPS_SCRIPT_TOKEN` | the new token from step 1 | Server only. **Never** prefix with `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_DEFAULT_LOCALE` | `bn` | |

Leave `NEXT_PUBLIC_API_BASE` **unset**. The web app always talks to its own
origin; that variable exists only for the Android build.

Anything prefixed `NEXT_PUBLIC_` is inlined into the JavaScript bundle and
readable by anyone who opens the app. The two secrets are read only by
`src/lib/server-env.ts`, which carries a `server-only` import so an accidental
client import fails the build instead of leaking.

### Deploy and check

```
GET https://<app>.vercel.app/            → 307 to /bn
GET https://<app>.vercel.app/bn          → 200, <html lang="bn">
GET https://<app>.vercel.app/en          → 200, <html lang="en">
GET https://<app>.vercel.app/api/health  → 200 with espRows and lastWrite
```

If `/api/health` returns:

| Response | Meaning | Fix |
|---|---|---|
| `401 UNAUTHORISED` | Token mismatch | The Vercel value and the Script Property differ |
| `503 NOT_CONFIGURED` | Variables missing | They were added to the wrong environment, or the deploy predates them |
| `502` mentioning an HTML page | Deployment not public | Apps Script → Deploy → access must be **Anyone** |
| `503 UPSTREAM_TIMEOUT` | Apps Script slow | Usually transient; the budget is 30 s |
| `501 UPSTREAM_ACTION_MISSING` | Script not redeployed | Step 2 was skipped or not deployed as a new version |

---

## 4. Rebuild the Android app against the deployed URL

The installed debug APK points at `http://192.168.0.121:3000` and works only
while your laptop is running `npm run dev` on the same WiFi.

```bash
# .env.local
NEXT_PUBLIC_API_BASE=https://<app>.vercel.app

npm run android:debug
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Drop `CAP_ALLOW_CLEARTEXT=1` — it is only for reaching a plain-HTTP dev server,
and HTTPS needs no exception.

For a release APK, see [MOBILE.md](MOBILE.md#release-signing). Generate the
keystore, keep it and both passwords somewhere you will still have them in two
years, then `npm run android:release`.

---

## 5. What still needs your hands

**Delete the test row.** `Reference_Readings` row 2, observer
`SYSTEM TEST - delete this row` — written to verify the field mapping.

**Take real reference readings.** This is the one thing nothing else can
substitute for. Phases 3 and 4 have never run on real paired data: the tab holds
only that test row. The comparison, Bland–Altman, calibration fit and salinity
card have all been verified against synthetic data injected in the browser, never
against your meters.

Take **8–10 PMS-714 readings alongside the node**, spread across **dry to wet**
soil. Eight is the minimum the fit accepts; a span under 15 percentage points
triggers the narrow-range warning and the fit will not be defensible.

**Confirm the PCD-431's TDS scale** (0.5 NaCl or 0.7 “442”). The two differ by
40% and the app cannot tell which your meter uses.

**Record soil texture per plot.** Without it the salinity card can only give a
relative ranking, not a class — deliberately, because applying ECe bands to a 1:5
extract understates salinity by close to an order of magnitude.

---

## 6. Not verified, and honest about it

- The offline banner with the network genuinely off
- The share sheet for a CSV or XLSX export on the device
- Pull-to-refresh as a gesture
- Any release-signed build
- The **System** theme on Android — the `androidx.webkit` fix is written and
  compiles, but the device disconnected before it could be confirmed. Light and
  Dark chosen explicitly both work.

## Verified

- Lighthouse on the dashboard: performance 96, accessibility 100, best practices
  100; accessibility 100 on all five routes
- 261 tests, covering conversions, statistics, pairing, calibration gates,
  normalisation, CSV escaping and sorting
- Both builds; the static export emits no `api` directory
- Live round trip against your sheet, including a written reference row
- The Android app on a physical device: Bengali by default, real data, no
  duplication, no renderer crashes
