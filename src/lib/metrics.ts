import type { EspReading } from './schemas';

/**
 * The metric registry.
 *
 * One entry per measurement the node reports. Everything downstream is derived
 * from this list — metric cards, chart series, table columns, export headers,
 * the correlation matrix, the data-quality panel and the alert rules. Adding a
 * sensor later means adding an object here and two translation keys; no view
 * component needs to change.
 *
 * `rain_state` is deliberately absent: it is a categorical label (Dry/Damp/Wet),
 * not a quantity, and is handled separately so it can never be averaged.
 */

export type MetricKey =
  | 'moisture'
  | 'soil_temp_c'
  | 'air_temp_c'
  | 'rh'
  | 'tds_ppm'
  | 'rain_wetness'
  | 'light_lux';

export type MetricStatus =
  /** Sensor is reporting. */
  | 'live'
  /** Sensor is installed but has never returned a value. */
  | 'no-signal';

export type MetricDefinition = {
  key: MetricKey;
  /** Key as it arrives from the Apps Script JSON. */
  sheetKey: keyof EspReading;
  /** Companion raw ADC column, where the node reports one. */
  rawAdcKey: keyof EspReading | null;
  /** Display unit. Never translated — these are read in English in the field. */
  unit: string;
  /** CSS custom property holding this metric's single hue. */
  hue: string;
  /**
   * Stroke dash for chart lines. Soil and air temperature share the temperature
   * hue because they are the same quantity in two media; the dash distinguishes
   * them without introducing a hue that means nothing.
   */
  strokeDash: string | null;
  /** Decimal places for display. */
  precision: number;
  /** Fixed axis domain where the sensor has a physical bound, else 'auto'. */
  domain: readonly [number, number] | 'auto';
  /**
   * Hard physical floor for an auto-scaled axis, or null where the quantity can
   * genuinely go below zero. Without this, padding an auto domain pushes the
   * axis under the floor and prints tick labels like "-46 ppm" — a reading that
   * cannot exist.
   */
  floor: number | null;
  /**
   * Smallest deviation worth investigating, in the metric's own unit.
   *
   * A robust z-score alone is not enough on this hardware: the ADC quantises,
   * so a flat run of readings gives a tiny local spread and an ordinary
   * one-step wobble scores as many sigma. Requiring an absolute departure as
   * well stops the outlier review filling with quantisation noise.
   *
   * Where an instrument figure exists it is used. Everything else is a stated
   * judgement — see docs/ASSUMPTIONS.md.
   */
  noiseFloor: number;
  /** Translation key under the `metrics` namespace. */
  i18nKey: string;
  status: MetricStatus;
  /**
   * Set when a zero or near-zero run is normal behaviour rather than a fault.
   * The quality panel and the outlier review read this so they do not flag
   * correct instrument behaviour as a problem.
   */
  expectedZeroNote: string | null;
  /** Whether the dashboard card carries a 24-hour sparkline. */
  sparkline: boolean;
};

export const metrics: readonly MetricDefinition[] = [
  {
    key: 'moisture',
    sheetKey: 'moisture',
    rawAdcKey: 'moisture_raw_adc',
    unit: '%',
    hue: '--moisture',
    strokeDash: null,
    precision: 1,
    domain: [0, 100],
    floor: 0,
    noiseFloor: 3, // PMS-714 accuracy is ±3.0 pp, so a smaller excursion cannot be distinguished from measurement noise by any instrument in this study.
    i18nKey: 'moisture',
    status: 'live',
    expectedZeroNote: null,
    sparkline: true,
  },
  {
    key: 'soil_temp_c',
    sheetKey: 'soil_temp_c',
    rawAdcKey: null,
    unit: '°C',
    hue: '--temperature',
    strokeDash: null,
    precision: 1,
    domain: 'auto',
    floor: null,
    noiseFloor: 1, // Judgement: buried soil temperature does not step by a whole degree between readings 30 s apart.
    i18nKey: 'soilTemp',
    status: 'live',
    expectedZeroNote: null,
    sparkline: true,
  },
  {
    key: 'air_temp_c',
    sheetKey: 'air_temp_c',
    rawAdcKey: null,
    unit: '°C',
    hue: '--temperature',
    strokeDash: '4 3',
    precision: 1,
    domain: 'auto',
    floor: null,
    noiseFloor: 1.5, // Judgement: air is more volatile than soil but not by degrees per half-minute.
    i18nKey: 'airTemp',
    status: 'live',
    expectedZeroNote: null,
    sparkline: true,
  },
  {
    key: 'rh',
    sheetKey: 'rh',
    rawAdcKey: null,
    unit: '%',
    hue: '--humidity',
    strokeDash: null,
    precision: 1,
    domain: [0, 100],
    floor: 0,
    noiseFloor: 5, // Judgement: RH sensors are noisy; smaller moves are not informative.
    i18nKey: 'humidity',
    status: 'live',
    expectedZeroNote: null,
    sparkline: true,
  },
  {
    key: 'tds_ppm',
    sheetKey: 'tds_ppm',
    rawAdcKey: 'tds_raw_adc',
    unit: 'ppm',
    hue: '--salinity',
    strokeDash: null,
    precision: 0,
    domain: 'auto',
    floor: 0,
    noiseFloor: 100, // Judgement: TDS is only meaningful in liquid, and entering liquid moves it by hundreds of ppm.
    i18nKey: 'tds',
    status: 'live',
    // The TDS probe reads 0 in air, which is most of the time. Long runs of
    // zeros are the instrument working correctly, not a dead sensor, and must
    // never be flagged as outliers.
    expectedZeroNote: 'tdsProbeInAir',
    sparkline: true,
  },
  {
    key: 'rain_wetness',
    sheetKey: 'rain_wetness',
    rawAdcKey: 'rain_raw_adc',
    unit: '%',
    hue: '--rain',
    strokeDash: null,
    precision: 1,
    domain: [0, 100],
    floor: 0,
    noiseFloor: 15, // Judgement: the board reads near 0 or clearly wet; small moves are drift.
    i18nKey: 'rainWetness',
    status: 'live',
    // A dry board sits near 0% almost always. Correct behaviour.
    expectedZeroNote: 'rainBoardDry',
    sparkline: true,
  },
  {
    key: 'light_lux',
    sheetKey: 'light_lux',
    rawAdcKey: null,
    unit: 'lux',
    hue: '--light',
    strokeDash: null,
    precision: 0,
    domain: 'auto',
    floor: 0,
    noiseFloor: 500, // Judgement: placeholder — the BH1750 has never reported, so this is untested.
    i18nKey: 'light',
    // The BH1750 is not working and this column is entirely empty. The card
    // renders disabled and the series is omitted from charts rather than drawn
    // as a flat line at zero, which would assert a measurement of darkness.
    status: 'no-signal',
    expectedZeroNote: null,
    sparkline: false,
  },
] as const;

const metricsByKey = new Map<MetricKey, MetricDefinition>(
  metrics.map((m) => [m.key, m]),
);

export function getMetric(key: MetricKey): MetricDefinition {
  const metric = metricsByKey.get(key);
  if (!metric) {
    throw new Error(`Unknown metric: ${key}`);
  }
  return metric;
}

/** Metrics that have ever reported, i.e. those worth putting on a chart. */
export const liveMetrics = metrics.filter((m) => m.status === 'live');

/** Metric keys that carry a companion raw ADC column, for calibration work. */
export const calibratableMetrics = metrics.filter((m) => m.rawAdcKey !== null);

/** The categorical rain state, kept out of the numeric registry on purpose. */
export const RAIN_STATES = ['Dry', 'Damp', 'Wet'] as const;
export type RainState = (typeof RAIN_STATES)[number];
