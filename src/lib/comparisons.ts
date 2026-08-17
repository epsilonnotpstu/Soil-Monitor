import {
  PCD_431,
  PMS_714,
  PMS_714_MOISTURE_UNCERTAINTY,
  uncertaintyFor,
  type Instrument,
} from './instruments';
import type { MetricKey } from './metrics';
import type { EspReading, ReferenceReading } from './schemas';

/**
 * Which node measurement is compared against which reference instrument.
 *
 * Only genuine like-for-like comparisons appear here. The PCD-431's temperature
 * reading is deliberately absent: it is the temperature of the liquid in a
 * beaker, not of the soil the DS18B20 is buried in, and plotting one against
 * the other would produce a regression between two different things.
 *
 * Adding a comparison later is one entry, exactly like the metric registry.
 */
export type ComparisonDefinition = {
  key: 'moisture' | 'tds';
  nodeKey: MetricKey;
  nodeField: keyof EspReading;
  referenceField: keyof ReferenceReading;
  /** Companion raw ADC column, for the calibration workshop. */
  rawAdcField: keyof EspReading | null;
  unit: string;
  hue: string;
  precision: number;
  instrument: Instrument;
  /** Translation key under the `metrics` namespace. */
  i18nKey: string;
};

export const comparisons: readonly ComparisonDefinition[] = [
  {
    key: 'moisture',
    nodeKey: 'moisture',
    nodeField: 'moisture',
    referenceField: 'pms_714_moisture',
    rawAdcField: 'moisture_raw_adc',
    unit: '%',
    hue: '--moisture',
    precision: 1,
    instrument: PMS_714,
    i18nKey: 'moisture',
  },
  {
    key: 'tds',
    nodeKey: 'tds_ppm',
    nodeField: 'tds_ppm',
    referenceField: 'pcd_431_tds_ppm',
    rawAdcField: 'tds_raw_adc',
    unit: 'ppm',
    hue: '--salinity',
    precision: 0,
    instrument: PCD_431,
    i18nKey: 'tds',
  },
];

export function getComparison(
  key: ComparisonDefinition['key'],
): ComparisonDefinition {
  const found = comparisons.find((c) => c.key === key);
  if (!found) throw new Error(`Unknown comparison: ${key}`);
  return found;
}

export function isComparisonKey(
  value: unknown,
): value is ComparisonDefinition['key'] {
  return comparisons.some((c) => c.key === value);
}

/**
 * The reference instrument's accuracy band for this comparison.
 *
 * The PMS-714 figure is a flat ±3.0 pp because it is quoted against full scale.
 * The PCD-431 is auto-ranging, so its band depends on the magnitude being read
 * and is resolved from a representative value. Returns null when the instrument
 * publishes no accuracy figure — in which case no band is drawn, rather than a
 * plausible-looking invented one.
 */
export function uncertaintyForComparison(
  comparison: ComparisonDefinition,
  representativeValue: number | null,
): number | null {
  if (comparison.key === 'moisture') {
    return PMS_714_MOISTURE_UNCERTAINTY.plusMinus;
  }

  if (representativeValue === null) return null;

  return (
    uncertaintyFor(comparison.instrument, representativeValue, comparison.unit)
      ?.plusMinus ?? null
  );
}
