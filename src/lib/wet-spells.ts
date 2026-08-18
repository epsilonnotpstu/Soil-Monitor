import { CHART_GAP_SECONDS } from './freshness';
import type { RainState } from './metrics';
import type { EspReading } from './schemas';
import { withTimestamps } from './series';

/**
 * Wet and dry spells, from the node's categorical `rain_state` column.
 *
 * `rain_state` is already written on every row and already shaded behind the
 * moisture chart, but it has never been measured — only drawn. Counting the
 * spells and their lengths is the descriptive statistic that shading implies.
 *
 * Three limits are structural, not stylistic:
 *
 * 1. **No rainfall depth, ever.** The board is a surface wetness sensor, not a
 *    tipping bucket. It reports that the surface is wet, never how much rain
 *    fell. Nothing in this module produces a millimetre figure, and nothing
 *    downstream should invent one.
 * 2. **Gaps end a spell.** The node only runs when powered and joined to a
 *    hotspot, so a six-hour hole is normal. Carrying a spell across one would
 *    assert that the surface stayed wet through hours nobody observed, which is
 *    exactly the kind of plausible wrong number this project exists to avoid.
 *    The same `CHART_GAP_SECONDS` that breaks a chart line breaks a spell.
 * 3. **A missing state is not "dry".** A blank `rain_state` ends the current
 *    spell and starts nothing. Treating unknown as dry would manufacture dry
 *    spells out of missing data.
 *
 * Durations are measured between the first and last reading of a run, so an
 * isolated single reading has a duration of zero. That is the honest figure —
 * the write interval is a documented expectation, not a measurement — and the
 * reading count is reported alongside so a one-sample spell is visible rather
 * than silently absent.
 */

export type SpellKind = 'wet' | 'dry';

export type Spell = {
  kind: SpellKind;
  /** ISO 8601 UTC of the first reading in the run. */
  from: string;
  /** ISO 8601 UTC of the last reading in the run. */
  to: string;
  /** Observed duration in seconds, first reading to last. */
  seconds: number;
  /** How many readings make up the run. */
  readings: number;
};

export type SpellSummary = {
  spells: Spell[];
  wetSpells: number;
  drySpells: number;
  longestWet: Spell | null;
  longestDry: Spell | null;
  /** Seconds actually observed, i.e. gaps excluded. */
  observedSeconds: number;
  wetSeconds: number;
  drySeconds: number;
  /**
   * Wet share of observed time, 0–1, or null when nothing was observed. Never a
   * share of wall-clock time — the denominator is what the node saw.
   */
  wetFraction: number | null;
};

/** `Damp` and `Wet` both mean the surface is not dry. */
function kindOf(state: string | null): SpellKind | null {
  if (state === null) return null;
  const rainState = state as RainState;
  if (rainState === 'Wet' || rainState === 'Damp') return 'wet';
  if (rainState === 'Dry') return 'dry';
  // An unrecognised label is treated as unknown rather than folded into a
  // bucket it may not belong to.
  return null;
}

const EMPTY: SpellSummary = {
  spells: [],
  wetSpells: 0,
  drySpells: 0,
  longestWet: null,
  longestDry: null,
  observedSeconds: 0,
  wetSeconds: 0,
  drySeconds: 0,
  wetFraction: null,
};

export function findSpells(
  readings: readonly EspReading[],
  gapSeconds: number = CHART_GAP_SECONDS,
): SpellSummary {
  const timed = withTimestamps(readings)
    .map((reading) => ({ at: Date.parse(reading.timestamp), reading }))
    .filter(({ at }) => Number.isFinite(at))
    .sort((a, b) => a.at - b.at);

  if (timed.length === 0) return EMPTY;

  const gapMs = gapSeconds * 1000;
  const spells: Spell[] = [];
  let observedMs = 0;

  let open: { kind: SpellKind; fromAt: number; toAt: number; count: number } | null =
    null;

  const close = () => {
    if (open === null) return;
    spells.push({
      kind: open.kind,
      from: new Date(open.fromAt).toISOString(),
      to: new Date(open.toAt).toISOString(),
      seconds: (open.toAt - open.fromAt) / 1000,
      readings: open.count,
    });
    open = null;
  };

  let previousAt: number | null = null;

  for (const { at, reading } of timed) {
    const contiguous = previousAt !== null && at - previousAt <= gapMs;
    if (contiguous && previousAt !== null) observedMs += at - previousAt;
    previousAt = at;

    const kind = kindOf(reading.rain_state);

    if (kind === null) {
      // Unknown state: end whatever was open and start nothing.
      close();
      continue;
    }

    if (open !== null && open.kind === kind && contiguous) {
      open.toAt = at;
      open.count += 1;
      continue;
    }

    close();
    open = { kind, fromAt: at, toAt: at, count: 1 };
  }

  close();

  const wet = spells.filter((s) => s.kind === 'wet');
  const dry = spells.filter((s) => s.kind === 'dry');
  const longest = (list: Spell[]): Spell | null =>
    list.reduce<Spell | null>(
      (best, s) => (best === null || s.seconds > best.seconds ? s : best),
      null,
    );

  const wetSeconds = wet.reduce((total, s) => total + s.seconds, 0);
  const drySeconds = dry.reduce((total, s) => total + s.seconds, 0);
  const observedSeconds = observedMs / 1000;

  return {
    spells,
    wetSpells: wet.length,
    drySpells: dry.length,
    longestWet: longest(wet),
    longestDry: longest(dry),
    observedSeconds,
    wetSeconds,
    drySeconds,
    wetFraction: observedSeconds > 0 ? wetSeconds / observedSeconds : null,
  };
}
