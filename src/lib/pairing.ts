import type { EspReading, ReferenceReading } from './schemas';
import { hasTimestamp } from './schemas';

/**
 * Matching a manual reference reading to the node record that describes the
 * same moment.
 *
 * Pairing is computed, never stored. There is deliberately no "paired node
 * record" column in the sheet, so changing the rule here does not require
 * rewriting history — and the rule is a judgement call that may well change.
 *
 * The rule: same location, nearest in time. The separation is always reported,
 * because it is the thing that decides whether the pair means anything. Soil
 * moisture changes fast after irrigation or rain, so a node reading taken forty
 * minutes from the meter reading may describe genuinely different soil. A stale
 * pair does not announce itself — it just quietly biases the regression — which
 * is why the gap is surfaced rather than hidden behind a threshold.
 */

/**
 * Separation beyond which a pair is flagged as possibly not comparable.
 *
 * ASSUMPTION, flagged in docs/ASSUMPTIONS.md: 10 minutes. Pairs beyond this are
 * warned about, not discarded — the observer knows whether the soil was
 * disturbed and the app does not.
 */
export const PAIR_WARN_SECONDS = 600;

/**
 * Separation beyond which a pair is excluded from fits by default.
 *
 * An hour is far enough that the two instruments are describing different
 * conditions in anything but perfectly stable soil. Still overridable.
 */
export const PAIR_MAX_SECONDS = 3600;

export type PairQuality = 'close' | 'loose' | 'distant';

export type Pair = {
  reference: ReferenceReading;
  node: EspReading;
  /** Absolute separation in seconds. */
  gapSeconds: number;
  /** Signed separation: positive when the node reading is later. */
  signedGapSeconds: number;
  quality: PairQuality;
};

export type UnpairedReference = {
  reference: ReferenceReading;
  reason: 'no_location' | 'no_timestamp' | 'no_node_readings_at_location';
};

export type PairingResult = {
  pairs: Pair[];
  unpaired: UnpairedReference[];
};

export function qualityFor(gapSeconds: number): PairQuality {
  if (gapSeconds <= PAIR_WARN_SECONDS) return 'close';
  if (gapSeconds <= PAIR_MAX_SECONDS) return 'loose';
  return 'distant';
}

type TimedNode = EspReading & { timestamp: string; at: number };

function indexNodeReadings(
  readings: readonly EspReading[],
): Map<string, TimedNode[]> {
  const byLocation = new Map<string, TimedNode[]>();

  for (const reading of readings) {
    if (!hasTimestamp(reading) || reading.location === null) continue;
    const at = Date.parse(reading.timestamp);
    if (Number.isNaN(at)) continue;

    const bucket = byLocation.get(reading.location);
    const entry: TimedNode = { ...reading, timestamp: reading.timestamp, at };
    if (bucket) bucket.push(entry);
    else byLocation.set(reading.location, [entry]);
  }

  for (const bucket of byLocation.values()) {
    bucket.sort((a, b) => a.at - b.at);
  }

  return byLocation;
}

/** Nearest entry to `target` in a time-sorted list, by binary search. */
function nearest(
  sorted: readonly TimedNode[],
  target: number,
): TimedNode | null {
  if (sorted.length === 0) return null;

  let low = 0;
  let high = sorted.length - 1;

  while (low < high) {
    const mid = (low + high) >> 1;
    const midEntry = sorted[mid];
    if (!midEntry) break;
    if (midEntry.at < target) low = mid + 1;
    else high = mid;
  }

  const candidate = sorted[low];
  const previous = sorted[low - 1];
  if (!candidate) return previous ?? null;
  if (!previous) return candidate;

  return Math.abs(candidate.at - target) < Math.abs(previous.at - target)
    ? candidate
    : previous;
}

/**
 * Pair every reference reading with the closest node record at the same
 * location.
 *
 * A reference reading with no location, no timestamp, or no node readings at
 * its location is returned as unpaired with the reason. It is never matched to
 * a different location's node just to produce a pair — that would fabricate a
 * comparison between two different plots.
 */
export function pairReadings(
  references: readonly ReferenceReading[],
  nodeReadings: readonly EspReading[],
): PairingResult {
  const byLocation = indexNodeReadings(nodeReadings);
  const pairs: Pair[] = [];
  const unpaired: UnpairedReference[] = [];

  for (const reference of references) {
    if (reference.location === null) {
      unpaired.push({ reference, reason: 'no_location' });
      continue;
    }

    if (reference.timestamp === null) {
      unpaired.push({ reference, reason: 'no_timestamp' });
      continue;
    }

    const at = Date.parse(reference.timestamp);
    if (Number.isNaN(at)) {
      unpaired.push({ reference, reason: 'no_timestamp' });
      continue;
    }

    const candidates = byLocation.get(reference.location);
    const match = candidates ? nearest(candidates, at) : null;

    if (!match) {
      unpaired.push({
        reference,
        reason: 'no_node_readings_at_location',
      });
      continue;
    }

    const signedGapSeconds = Math.round((match.at - at) / 1000);
    const gapSeconds = Math.abs(signedGapSeconds);

    pairs.push({
      reference,
      node: match,
      gapSeconds,
      signedGapSeconds,
      quality: qualityFor(gapSeconds),
    });
  }

  return { pairs, unpaired };
}

/**
 * Replace one pair's node record with an explicitly chosen one.
 *
 * The observer may know something the timestamps do not — that the meter was
 * read before the node was powered on, say. Manual override is always available
 * and the recomputed gap is shown for the new match too.
 */
export function overridePair(pair: Pair, node: EspReading): Pair | null {
  if (!hasTimestamp(node) || pair.reference.timestamp === null) return null;

  const nodeAt = Date.parse(node.timestamp);
  const referenceAt = Date.parse(pair.reference.timestamp);
  if (Number.isNaN(nodeAt) || Number.isNaN(referenceAt)) return null;

  const signedGapSeconds = Math.round((nodeAt - referenceAt) / 1000);
  const gapSeconds = Math.abs(signedGapSeconds);

  return {
    reference: pair.reference,
    node,
    gapSeconds,
    signedGapSeconds,
    quality: qualityFor(gapSeconds),
  };
}

/** Pairs close enough to include in a fit by default. */
export function usablePairs(pairs: readonly Pair[]): Pair[] {
  return pairs.filter((p) => p.quality !== 'distant');
}
