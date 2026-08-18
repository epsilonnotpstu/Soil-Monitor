# P@SN · P@SN

An English monitoring and analysis dashboard for a field soil-and-water sensor
project at **Patuakhali Science and Technology University**.

The app shipped bilingual বাংলা/English; the Bengali half was removed on the
supervisor's instruction. The `[locale]` routing is kept with a single locale,
because it is what puts a correct `lang` on `<html>` before first paint and what
the Capacitor export resolves routes against.

A two-board sensor node (ESP8266 + Arduino Uno) pushes readings into a Google
Sheet every 30 seconds. Three handheld laboratory reference meters are read by
hand and entered through the app.

**The point of the product is to compare the cheap sensor node against the
expensive reference meters, derive a calibration equation, and show honestly how
accurate the node is.** The live gauges are supporting cast; the comparison,
calibration and analysis views are the product.

This is undergraduate thesis work that will be defended in front of an examiner,
so the failure mode that matters is not a crash — it is a plausible wrong number.
Every statistic is computed in a tested module, every assumption is written down
in [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md), and a missing reading is never
silently rendered as a zero.

## Stack

| Concern | Choice |
|---|---|
| Framework | Next.js 16, App Router, TypeScript strict + `noUncheckedIndexedAccess` |
| Styling | Tailwind CSS v4, CSS-variable design tokens |
| Primitives | Radix UI, vendored in `components/ui` (shadcn-style) |
| Data | TanStack Query v5 — all fetching is client-side |
| Charts | Recharts, with D3 scales where Recharts is limiting |
| Motion | Motion (Framer) |
| Statistics | simple-statistics |
| Validation | Zod at every boundary; types inferred from schemas |
| i18n | next-intl, single locale, route-based `/en` |
| Tests | Vitest |
| Mobile | Capacitor, Android |

## Quick start

```bash
npm install
cp .env.example .env.local     # then fill in APPS_SCRIPT_URL and APPS_SCRIPT_TOKEN
npm run dev                    # http://localhost:3000 → redirects to /en
```

The app runs without credentials: data routes answer `503 NOT_CONFIGURED` and the
UI says exactly that, rather than pretending the upstream is down.

```bash
npm run verify         # messages + typecheck + lint + tests
npm run build          # web build for Vercel
npm run build:mobile   # static export into out/ for Capacitor
```

## Three architectural decisions everything else follows from

**1. Every fetch is client-side.** The mobile target is `output: 'export'`, which
cannot run route handlers. No server component ever touches the sheet.
`src/lib/api-client.ts` prefixes `NEXT_PUBLIC_API_BASE`, so the web build talks to
same-origin routes and the Android build talks to the deployed Vercel API. No
component calls `fetch` directly — that one indirection is the whole dual build.

**2. Normalisation happens at exactly one boundary.** `src/lib/normalise.ts`
turns blank into `null`, numeric strings into numbers, and datetimes into ISO 8601
UTC. Downstream types are `number | null`, never `number`. A blank renders as an
em dash; a `0` renders as `0`, because a TDS probe in air really does read zero
and conflating it with "no reading" would corrupt the analysis.

**3. Apps Script always returns 200.** Even for failures — an auth rejection is a
`200` with `{"error":"unauthorised"}`. `src/lib/sheets.ts` inspects the body,
never the status, and the route layer translates it into a real status with a
machine-readable code.

## Built to be extended

Four data-driven registries, so a later integration is a table entry rather than
a refactor:

- **`lib/metrics.ts`** — adding a sensor is one object; cards, charts, tables,
  exports and the quality panel all follow.
- **`lib/instruments.ts`** — each reference meter carries its own ranges and
  accuracy formula, so a new meter brings its own uncertainty band.
- **`lib/providers/`** — the data source sits behind an interface; MQTT or
  Postgres later means one new file.
- **`lib/alerts.ts`** — threshold rules per metric.

## Documentation

- **[CONTEXT.md](docs/CONTEXT.md) — start here.** The full project handoff: what
  this is for, the decisions everything follows from, the traps, and what is
  still outstanding
- [SETUP.md](docs/SETUP.md) — install, commands, layout, and the two conventions
  that will bite you
- [ASSUMPTIONS.md](docs/ASSUMPTIONS.md) — every constant, threshold and
  conversion factor with its basis
- [APPS_SCRIPT.md](docs/APPS_SCRIPT.md) — the upstream API and the calibration
  branch to add
- [DEPLOY.md](docs/DEPLOY.md) — Vercel, secrets, CORS, caching
- [MOBILE.md](docs/MOBILE.md) — Capacitor and the constraints it imposes on the
  web build

## Status

| Phase | State |
|---|---|
| 1 · Foundation | Done — i18n, design tokens, shell, health route, domain modules |
| 2 · Live dashboard | Done — live metric cards, staleness, time-series chart, gap rendering |
| 3 · Reference entry and comparison | Done — entry form, pairing, scatter, Bland–Altman, statistics |
| 4 · Calibration workshop | Done — fit, residuals, firmware constants, saved runs |
| 5 · Analysis | Done — quality, diurnal, correlation, lag, salinity, outliers |
| 6 · Records and export | Done — virtualised table, CSV/XLSX with assumptions sheet, figure export |
| 7 · Android | Done — Capacitor project, offline cache, share-sheet export, debug APK builds |
| 8 · Polish | Done — error boundaries, keyboard nav, Lighthouse 96 perf / 100 a11y |
