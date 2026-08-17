# Setup

## Requirements

- Node.js 20.9 or newer (built and tested on 22.x)
- npm 10 or newer
- For the Android build only: JDK 21 and the Android SDK

## Install

```bash
npm install
cp .env.example .env.local
```

Then fill in `.env.local`:

```
APPS_SCRIPT_URL=https://script.google.com/macros/s/.../exec
APPS_SCRIPT_TOKEN=your-read-token
NEXT_PUBLIC_API_BASE=
NEXT_PUBLIC_DEFAULT_LOCALE=bn
```

`.env.local` is gitignored. **Never commit real values, and never give the URL or
token a `NEXT_PUBLIC_` prefix** — anything so prefixed is inlined into the
JavaScript bundle and readable by anyone who opens the app. The two secrets are
read only by `src/lib/server-env.ts`, which is guarded by a `server-only` import
so an accidental client import fails the build instead of leaking.

The app runs without credentials. Every data route answers `503` with
`{"error":{"code":"NOT_CONFIGURED",...}}` and the UI says so precisely, rather
than pretending Google is down.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server on http://localhost:3000 |
| `npm run build` | Web build for Vercel |
| `npm run build:mobile` | Static export into `out/` for Capacitor |
| `npm run typecheck` | `tsc --noEmit`, strict + `noUncheckedIndexedAccess` |
| `npm run test` | Vitest |
| `npm run lint` | ESLint |
| `npm run check:messages` | Fails if any translation key is missing from a locale |
| `npm run verify` | All four checks in sequence |

`check:messages` runs automatically before both builds, so a missing translation
breaks the build rather than silently falling back to the other language.

## Project layout

```
src/
  app/[locale]/(dashboard)/   Pages. Root layout lives under [locale] so
                              <html lang> is right on first paint.
  app/api/                    Route handlers, named *.api.ts (see below)
  components/ui/              Primitives over Radix
  components/charts/          Chart components
  components/shell/           Sidebar, bottom tabs, header
  lib/api-client.ts           The only place fetch is called
  lib/sheets.ts               Apps Script client + error translation
  lib/normalise.ts            Sheet value normalisation
  lib/schemas.ts              Zod schemas; types are inferred from these
  lib/metrics.ts              Metric registry — add a sensor here
  lib/instruments.ts          Reference meter registry
  lib/providers/              Data source abstraction
  lib/units.ts                Conversions and salinity classification
  messages/{bn,en}.json       Every string
```

## Two things that will bite you if you don't know them

**API routes are named `route.api.ts`, not `route.ts`.** The mobile target is a
static export, which cannot run route handlers. `next.config.ts` drops `api.ts`
from `pageExtensions` when `MOBILE_BUILD=1`, which removes the whole `src/app/api`
tree from that build. Naming a route `route.ts` would break `npm run build:mobile`.

**No component may call `fetch` directly.** Everything goes through
`src/lib/api-client.ts`, which prefixes `NEXT_PUBLIC_API_BASE`. That single
indirection is what lets the Android app call the deployed Vercel API. Bypassing
it produces a build that works on the web and silently fails on a device.

## Adding a new sensor

Add one entry to `metrics` in `src/lib/metrics.ts` and one label pair to both
message files. Metric cards, chart series, table columns, export headers, the
correlation matrix and the quality panel all read from that registry, so nothing
else needs to change.
