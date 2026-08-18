# P@SN

Start by reading **@docs/CONTEXT.md**. It is the full project handoff: what this
is, what it is for, the decisions everything else follows from, the traps that
will bite you, and what is still outstanding.

Three things matter more than anything else here:

1. **A plausible wrong number is worse than a crash.** This is thesis work that
   will be defended in front of an examiner. Statistics live in tested modules,
   thresholds are written down with their basis in `docs/ASSUMPTIONS.md`, and a
   missing reading is never rendered as a zero.
2. **API routes are named `route.api.ts`.** That is what excludes them from the
   Android static export. After touching `next.config.ts`, verify `out/` has no
   `api` directory.
3. **Run `npm run verify` before committing** — messages, typecheck, lint, tests.

The app is **English only** and named **P@SN**. It shipped bilingual as
Mrittika; both changed on the supervisor's instruction. `[locale]` routing is
kept with the single locale `en`, so every URL is prefixed `/en` — do not tear
it out, it is what gives `<html lang>` on first paint and what the Capacitor
export resolves routes against.

The supervisor also asked for a **colourful** interface, so `docs/CONTEXT.md` §8
now reads differently from the original brief: a hue still identifies a thing
and never decorates, but it covers far more surface. Derive new colours through
the four-token families in `globals.css` rather than hand-picking them, and
remember that a path on a device looks like `/compare/index.html` — route
comparisons go through `isActivePath` in `components/shell/nav-items.ts`.

@AGENTS.md
