# Mrittika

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

@AGENTS.md
