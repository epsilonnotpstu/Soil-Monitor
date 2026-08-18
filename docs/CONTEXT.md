# P@SN — project context

Read this first. It is written for someone (or some model) picking the project up
with no memory of how it got here. Everything below is current as of the last
session; where something is unverified it says so.

---

## 1. What this is, and what it is for

**P@SN** is an English dashboard for an undergraduate thesis at **Patuakhali
Science and Technology University**.

It shipped bilingual বাংলা/English under the name Mrittika (মৃত্তিকা, "soil").
Both were changed on the supervisor's instruction: the Bengali half was removed
and the app renamed. `[locale]` routing survives with a single locale — it is
what gives `<html lang>` on first paint and what the Capacitor export resolves
routes against — so every URL is still prefixed `/en`.

A two-board field node (ESP8266 + Arduino Uno) writes readings into a Google
Sheet every 30 seconds. Three handheld laboratory meters are read by hand and
typed into the app.

**The product is not the live gauges.** It is the honest comparison of a cheap
sensor node against expensive reference meters: the pairing, the regression, the
Bland–Altman agreement, and the calibration constants that go back into the
firmware. The dashboard is supporting cast.

This will be defended in front of an examiner. **The failure mode that matters is
not a crash — it is a plausible wrong number.** Every statistic lives in a tested
module, every threshold is written down with its basis, and a missing reading is
never rendered as a zero. When making changes, preserve that bias.

---

## 2. Current state

| | |
|---|---|
| Live web | **https://mrittika-psi.vercel.app** (public, Vercel project `mrittika`) |
| Repo | https://github.com/epsilonnotpstu/Soil-Monitor — **public**, default branch `main` |
| Branch | `main`, 14 commits, all eight phases complete |
| Tests | 261 passing across 13 files |
| Source | 133 TypeScript files under `src/` |
| Android | Debug APK builds and is installed on a Redmi (`veux`); points at the Vercel URL |
| Lighthouse | Dashboard: performance 96, accessibility 100, best practices 100. Accessibility 100 on all five routes |

Sheet contents as last checked: **178 node rows**, **1 reference row** (a test row
that should be deleted), last node write 2026-08-17.

---

## 3. The three architectural decisions everything follows from

**a. Every fetch is client-side.** The Android target is a Capacitor wrapper
around `output: 'export'`, which cannot run route handlers. No server component
ever touches the sheet. All data flows:

```
component → TanStack Query → src/lib/api-client.ts → Vercel route → src/lib/sheets.ts → Apps Script
```

`api-client.ts` is the only place `fetch` is called. Bypassing it produces code
that works on the web and silently fails on a device.

**b. Normalisation happens at exactly one boundary** — `src/lib/normalise.ts`.
Blank → `null`, numeric string → number, datetime → ISO 8601 UTC anchored to
Asia/Dhaka. Downstream types are `number | null`, never `number`.
`noUncheckedIndexedAccess` makes the compiler enforce it.

**c. Apps Script always returns HTTP 200**, even for failures. `sheets.ts`
inspects the *body*, never the status, and throws a typed `UpstreamError` that
routes map to real statuses. There are **two** upstream error conventions: the
token check returns JSON `{"error":"unauthorised"}`, while every thrown exception
returns plain text `ERROR: …`. Both are handled.

---

## 4. Traps that will bite you

These were all found the hard way. Do not undo them.

**API routes are named `route.api.ts`, not `route.ts`.** `next.config.ts` drops
`api.ts` from `pageExtensions` when `MOBILE_BUILD=1`, which removes the whole
`src/app/api` tree from the static export. Renaming one to `route.ts` breaks
`npm run build:mobile`. **After touching `next.config.ts`, always check that
`out/` contains no `api` directory.**

**Capacitor does not resolve directory URLs.** A request for `/en/settings/` is
*not* served as `/en/settings/index.html`; it falls back to the root document.
`scripts/write-export-entry.ts` handles this by redirecting any path ending in
`/` to `path + 'index.html'`, plus a guard so a serving fault degrades to a blank
screen rather than an infinite redirect. The original symptom was
`https://localhost/en/en/en/en/...` in logcat.

**Do not gate rendering on an async native check.** A previous
`PreferencesGate` held the tree until Capacitor Preferences loaded; the
build-time prerender produced the full shell while the device produced `null`,
and React mounted a *second copy of the whole app* below the first. Read
preferences through the external store and let a late value cause a re-render.

**Preferences are written to both localStorage and Capacitor Preferences on
native.** The boot redirect in `out/index.html` is plain HTML loaded before any
plugin exists, so localStorage is the only store it can read.

**`NEXT_PUBLIC_API_BASE` is read only on native** (`src/lib/api-client.ts`). A
LAN address baked in for an Android build otherwise makes every browser request
cross-origin and breaks the web app.

**The Android WebView reports `prefers-color-scheme: light`** regardless of the
phone. `MainActivity` enables algorithmic darkening via `androidx.webkit` to fix
this. Confirmed on a device.

**Algorithmic darkening comes with a condition, and breaking it is silent.** The
WebView auto-inverts any page that declares support for light *only*. Setting
`documentElement.style.colorScheme = 'light'` — which the theme script and
provider both used to do — is exactly that declaration, so on a phone in night
mode the app's own **Light** theme rendered half-inverted: light palette over a
forcibly darkened ground, looking like a broken stylesheet. The fix is
`:root { color-scheme: light dark; }` in `globals.css` and **nothing narrowing it
at runtime**; the `.dark` class alone decides the palette. The two settings are a
pair — change one and check the other, in both themes, on a device.

**Downloads need the share sheet on Android.** A plain `<a download>` silently
does nothing in the WebView; `src/lib/native-download.ts` intercepts, writes via
Filesystem, and opens the share sheet.

---

## 5. Domain facts that must not drift

Full detail with citations in **[ASSUMPTIONS.md](ASSUMPTIONS.md)**. The
load-bearing ones:

- **PMS-714 moisture accuracy is ±3.0 percentage points** — ±(5% F.S. + 5 d) on a
  50% full scale. This is the ceiling on the whole moisture comparison. The app
  must never present the node as more accurate than its reference.
- **PCD-431 is range-dependent**: ±61 µS/cm on the 2000 µS range, ±610 on the
  20 mS range. Liquid only.
- **The salinity pen is calibrated at 7 and 40 ppt.** A 1:5 extract at 0–0.5 ppt
  is extrapolation — flagged, excluded from fits by default, never blocked.
- **ECe class bands (<2, 2–4, 4–8, 8–16, >16 dS/m) apply only to a saturation
  extract.** A 1:5 extract reads 5–14× lower depending on texture (sandy 10–14,
  loam 7–9, clay 5–6). Applying the bands directly would misclassify every plot.
  `classifySalinity` cannot be called without stating the basis, and a 1:5
  reading with no texture returns a relative ranking with **no class**. Keep that
  property.
- **A TDS reading of 0 is normal** (probe in air). Rain wetness near 0% is
  normal. Multi-hour gaps are normal (the node only runs when powered and on a
  hotspot). None of these are faults.
- **`light_lux` is empty** — the BH1750 has never worked.
- Calibration **refuses below 8 points** and **warns below a 15 pp span**.
- Outliers need both a robust z-score above 3 **and** an absolute departure above
  a per-metric noise floor; moisture's floor is the PMS-714's own ±3.0 pp.

---

## 6. Layout

```
src/
  app/[locale]/(dashboard)/   pages; root layout is under [locale] so <html lang> is right on first paint
  app/api/**/route.api.ts     route handlers (excluded from the mobile export)
  components/{ui,charts,shell,metrics,dashboard,compare,calibration,analysis,records,reference,providers,theme}
  hooks/                      use-readings, use-reference, use-calibration, use-format, use-now, use-dashboard-params
  lib/
    api-client.ts     the only fetch
    sheets.ts         Apps Script client + error translation
    normalise.ts      the one normalisation boundary
    schemas.ts        Zod; all types inferred from here
    metrics.ts        METRIC REGISTRY — add a sensor here and it appears everywhere
    instruments.ts    meter ranges and accuracy formulas
    comparisons.ts    which node metric pairs with which reference field
    sample-types.ts   which instruments apply to which sample
    units.ts          conversions + salinity classification
    stats.ts          regression, error stats, Bland-Altman
    calibration.ts    fit + refusal gates + firmware constants
    analysis.ts       quality, diurnal, daily, outliers
    correlation.ts    matrix + soil/air lag
    series.ts         chart rows, gap splitting, nice axes
    records.ts, csv.ts, export-columns.ts, export-assumptions.ts, figure-export.ts
    providers/        DataProvider interface + SheetsProvider
  messages/{bn,en}.json
apps-script/Code.gs
android/
docs/
```

### Registries — extend these, do not fork them

`metrics.ts`, `instruments.ts`, `comparisons.ts`, `providers/`. Adding a sensor
is one object in `metrics.ts` plus two translation keys; cards, charts, tables,
exports, the correlation matrix and the quality panel all follow.

---

## 7. Commands

```bash
npm run dev            # http://localhost:3000 → /en
npm run verify         # messages + typecheck + lint + tests — run before every commit
npm run build          # web
npm run build:mobile   # static export to out/ + writes out/index.html
npm run android:debug  # export + cap sync + assembleDebug
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Environment lives in `.env.local` (gitignored): `APPS_SCRIPT_URL`,
`APPS_SCRIPT_TOKEN`, `NEXT_PUBLIC_API_BASE` (native only),
`NEXT_PUBLIC_DEFAULT_LOCALE`.

Android builds against a plain-HTTP dev server need `CAP_ALLOW_CLEARTEXT=1`;
debug-only cleartext config lives in `android/app/src/debug/`.

---

## 8. Design language

Field notebook meets laboratory instrument — **in full colour since the
supervisor asked for it, twice.** The first pass tinted only the cards and still
read as a black app; colour now reaches the ground itself. Dense and precise,
but no longer quiet.

- The ground is tinted, never neutral: a cool paper `#EEF3FD` in light, a deep
  indigo `#0D1024` in dark — explicitly **not black**, which was the note that
  prompted the second pass. Behind everything sits an ambient wash of three wide
  hue pools on a fixed pseudo-element (`body::before`), so it tints without
  repainting on scroll. Dark mode is **re-derived**, not inverted.
- **One hue per metric, and one per navigation destination.** A hue identifies a
  thing — a sensor, a section — and is used for its card ground, top rule,
  label, value, chart stroke, legend swatch and table rule. It never decorates
  and it never implies a verdict: a red card is the temperature sensor, not a
  warning. Alarm states are carried by the status tokens and by words.
- Each hue ships as five tokens, derived in `globals.css` rather than
  hand-picked, so light and dark stay in step: `--x` (strokes and fills),
  `--x-ink` (mixed toward `--text`, safe as text), `--x-tint` (mixed toward
  `--surface`, a ground), `--x-line` (mixed toward `--border`, a hairline) and
  `--x-glow` (low alpha, for washes). They are declared on `:root, .dark`
  together so each mix resolves against whichever palette won. **Never
  hand-mix a shade at a call site** — that is how a colour ends up correct in
  one theme and unreadable in the other.
- A card goes grey only when there is genuinely nothing to show. **Staleness is
  said in words**, not by draining colour — this node is stale most of the time
  by design, and greying for it left the whole dashboard monochrome.
- Surfaces are slightly translucent (`.surface-glass`) so the wash reads through
  them rather than being punched out. Separation by 1px hairline and tone shift;
  **no drop shadows** except popovers. Gradients are now allowed as chrome —
  card washes, the hue thread along the header, page titles — but never as data:
  the only gradient that touches a measurement is the area fill under a
  per-sensor panel chart, bounded by that metric's own axis, asserting nothing.
- All numerals in JetBrains Mono with `tabular-nums`, so digits hold their column
  as values update.
- **Never a fixed pixel height on a container holding text.** The rule outlived
  the Bengali it was written for: labels still wrap on a phone.
- Motion is functional or cut. **Never animate a number counting up** — it
  displays values that were never measured.

---

## 9. Outstanding — what a new session should pick up

**1. Rotate the Apps Script token.** Still the committed placeholder
`CHANGE_ME_TO_A_LONG_RANDOM_STRING`, readable in the public repo's history. The
live site and the phone both use it. `openssl rand -hex 32`, then Script
Properties → Vercel → `.env.local`. This is the highest-priority item.

**2. Redeploy the Apps Script.** `apps-script/Code.gs` here has the
`action=calibration` branch and reads config from Script Properties; the
*deployed* version has neither. Until then `/api/calibration` returns
`501 UPSTREAM_ACTION_MISSING` and saving a calibration run fails. Deploy →
Manage deployments → **New version**, then run `setupSheets` once.

**3. Real reference readings.** The single biggest gap. `Reference_Readings`
holds only a test row, so **Phases 3 and 4 have never run on real paired data** —
they were verified with synthetic pairs injected at the browser network layer,
never against the actual meters. Needs 8–10 PMS-714 readings alongside the node,
spread dry to wet.

**4. Delete the test row** — `Reference_Readings` row 2, observer
`SYSTEM TEST - delete this row`.

**5. Confirm the PCD-431's TDS scale** (0.5 NaCl or 0.7 "442"). They differ by
40% and the app cannot tell which the meter uses.

**6. Tidy** — two stale remote branches
(`feat/phase-1-foundation`, `feat/phase-7-android`) could be deleted; `main` has
everything.

---

## 10. Verified vs not

**Verified:** live round trip against the real sheet including a written
reference row; both builds with no `api` directory in the export; 261 tests;
Lighthouse scores above; the Android app on a physical device (English,
real data from Vercel, no duplication, no renderer crashes, deep routes render).

**Not verified:** the offline banner with the network genuinely off; the share
sheet for an export on the device; pull-to-refresh as a gesture; any
release-signed build; and — most importantly — **every statistic in the
comparison and calibration views against real paired readings**.

**Verified since:** Light, Dark and System themes all render correctly on the
device, in both the colourful light and dark palettes.

---

## 11. How the work was done, and how to continue it

Eight phases, one branch and one commit each, each ending with typecheck, tests
and both builds green. Commit messages are long on purpose: they record *why* a
decision was made and which bugs real usage exposed. Read them before changing
something that looks odd — it is usually deliberate.

Judgement calls are stated rather than buried. Where a number is a guess it says
so, in `ASSUMPTIONS.md` and in the UI. Keep that habit: this codebase's value to
its author is that an examiner can ask "why that number?" about anything on
screen and get an answer.
