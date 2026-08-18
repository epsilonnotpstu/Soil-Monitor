import {
  absoluteHumidityGM3,
  dewPointC,
  soilAirDeltaC,
  vapourPressureDeficitKPa,
} from './atmospheric';
import type { EspReading } from './schemas';

/**
 * The derived registry.
 *
 * `metrics.ts` is the registry of things the node *measures*; this is the
 * registry of things computed from them. It is a separate list rather than a
 * few more entries in `metrics.ts` because a metric is defined by its
 * `sheetKey: keyof EspReading`, and a derived quantity has no sheet column at
 * all. Widening that type to accommodate these would weaken the guarantee that
 * every metric corresponds to something the node actually wrote.
 *
 * Everything else follows the same pattern deliberately: cards, charts and
 * export columns are all built from this list, so a fifth derived quantity is
 * one object plus two translation keys.
 *
 * Every entry states which published formula it comes from, and none of them
 * claims an uncertainty band — the node's air/RH sensor has no accuracy figure
 * recorded anywhere in this project, so any band would be invented.
 */

export type DerivedKey =
  | 'dew_point_c'
  | 'vpd_kpa'
  | 'abs_humidity_g_m3'
  | 'soil_air_delta_c';

export type DerivedDefinition = {
  key: DerivedKey;
  /** Display unit. Never translated — read in English in the field. */
  unit: string;
  /** CSS custom property holding this series' hue. */
  hue: string;
  /**
   * Stroke dash. Dew point and absolute humidity share the humidity hue, and
   * the soil-minus-air difference shares the temperature hue, exactly as soil
   * and air temperature already do — the dash separates members of a family
   * without inventing a hue that means nothing.
   */
  strokeDash: string | null;
  precision: number;
  /** Fixed axis domain where the quantity has a physical bound, else 'auto'. */
  domain: readonly [number, number] | 'auto';
  /** Hard axis floor, or null where the value can genuinely go negative. */
  floor: number | null;
  /** Translation key under the `derived` namespace. */
  i18nKey: string;
  /** Node columns this needs, so an empty card can say what is missing. */
  inputs: readonly (keyof EspReading)[];
  compute: (reading: EspReading) => number | null;
};

export const derivedMetrics: readonly DerivedDefinition[] = [
  {
    key: 'dew_point_c',
    unit: '°C',
    hue: '--humidity',
    strokeDash: '4 3',
    precision: 1,
    domain: 'auto',
    // A dew point below zero is physically ordinary, just not in Patuakhali.
    floor: null,
    i18nKey: 'dewPoint',
    inputs: ['air_temp_c', 'rh'],
    compute: (r) => dewPointC(r.air_temp_c, r.rh),
  },
  {
    key: 'vpd_kpa',
    unit: 'kPa',
    hue: '--vpd',
    strokeDash: null,
    precision: 2,
    domain: 'auto',
    // Saturated air gives exactly 0; the deficit cannot be negative.
    floor: 0,
    i18nKey: 'vpd',
    inputs: ['air_temp_c', 'rh'],
    compute: (r) => vapourPressureDeficitKPa(r.air_temp_c, r.rh),
  },
  {
    key: 'abs_humidity_g_m3',
    unit: 'g/m³',
    hue: '--humidity',
    strokeDash: '2 2',
    precision: 1,
    domain: 'auto',
    floor: 0,
    i18nKey: 'absoluteHumidity',
    inputs: ['air_temp_c', 'rh'],
    compute: (r) => absoluteHumidityGM3(r.air_temp_c, r.rh),
  },
  {
    key: 'soil_air_delta_c',
    unit: '°C',
    hue: '--temperature',
    strokeDash: '2 2',
    precision: 1,
    domain: 'auto',
    // The whole point of this series is that it crosses zero through the day.
    floor: null,
    i18nKey: 'soilAirDelta',
    inputs: ['soil_temp_c', 'air_temp_c'],
    compute: (r) => soilAirDeltaC(r.soil_temp_c, r.air_temp_c),
  },
] as const;

const derivedByKey = new Map<DerivedKey, DerivedDefinition>(
  derivedMetrics.map((d) => [d.key, d]),
);

export function getDerived(key: DerivedKey): DerivedDefinition {
  const definition = derivedByKey.get(key);
  if (!definition) throw new Error(`Unknown derived quantity: ${key}`);
  return definition;
}

/** The atmospheric subset, which shares one card and one set of caveats. */
export const atmosphericKeys = [
  'dew_point_c',
  'vpd_kpa',
  'abs_humidity_g_m3',
] as const satisfies readonly DerivedKey[];

export type DerivedPoint = {
  /** ISO 8601 UTC, carried through from the reading. */
  timestamp: string;
  value: number;
};

/**
 * Values of one derived quantity over a run of readings, oldest first.
 *
 * Rows the quantity cannot be computed for are dropped rather than emitted as
 * null, because the caller is charting or averaging: a gap in the inputs is a
 * gap in the output, and the chart's own gap handling decides how to draw it.
 */
export function derivedSeries(
  readings: readonly EspReading[],
  key: DerivedKey,
): DerivedPoint[] {
  const definition = getDerived(key);
  const points: DerivedPoint[] = [];

  for (const reading of readings) {
    if (reading.timestamp === null) continue;
    const value = definition.compute(reading);
    if (value === null || !Number.isFinite(value)) continue;
    points.push({ timestamp: reading.timestamp, value });
  }

  return points.sort(
    (a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp),
  );
}

/**
 * The most recent computable value, with the instant it belongs to.
 *
 * Deliberately not "the value from the latest reading": if the newest row is
 * missing RH, the honest answer is the last dew point that was actually
 * derivable, labelled with its own timestamp, rather than a dash that hides a
 * perfectly good reading from four minutes earlier.
 */
export function latestDerived(
  readings: readonly EspReading[],
  key: DerivedKey,
): DerivedPoint | null {
  const series = derivedSeries(readings, key);
  return series.length === 0 ? null : (series[series.length - 1] ?? null);
}
