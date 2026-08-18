import { describe, expect, it } from 'vitest';
import {
  atmosphericKeys,
  derivedMetrics,
  derivedSeries,
  getDerived,
  latestDerived,
} from './derived';
import type { EspReading } from './schemas';

function reading(
  timestamp: string | null,
  overrides: Partial<EspReading> = {},
): EspReading {
  return {
    id: `n-${timestamp}`,
    timestamp,
    location: 'P-01',
    moisture_raw_adc: null,
    moisture: null,
    tds_raw_adc: null,
    tds_ppm: null,
    rain_raw_adc: null,
    rain_wetness: null,
    rain_state: null,
    soil_temp_c: null,
    air_temp_c: null,
    rh: null,
    light_lux: null,
    ...overrides,
  };
}

describe('the derived registry', () => {
  it('gives every entry a unique key', () => {
    const keys = derivedMetrics.map((d) => d.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('declares the node columns each entry consumes', () => {
    for (const definition of derivedMetrics) {
      expect(definition.inputs.length).toBeGreaterThan(0);
    }
  });

  it('resolves a definition by key and refuses an unknown one', () => {
    expect(getDerived('vpd_kpa').unit).toBe('kPa');
    // @ts-expect-error — the key is not in the union, which is the point.
    expect(() => getDerived('rainfall_mm')).toThrow();
  });

  it('keeps the atmospheric subset inside the registry', () => {
    for (const key of atmosphericKeys) {
      expect(derivedMetrics.some((d) => d.key === key)).toBe(true);
    }
  });

  it('floors only the quantities that cannot go negative', () => {
    expect(getDerived('vpd_kpa').floor).toBe(0);
    expect(getDerived('abs_humidity_g_m3').floor).toBe(0);
    // Both of these cross zero in ordinary use and must not be clamped.
    expect(getDerived('dew_point_c').floor).toBeNull();
    expect(getDerived('soil_air_delta_c').floor).toBeNull();
  });
});

describe('computing a derived value from a reading', () => {
  it('computes each quantity from the columns it declares', () => {
    const row = reading('2026-08-17T06:00:00Z', {
      air_temp_c: 25,
      rh: 60,
      soil_temp_c: 27.5,
    });

    expect(getDerived('dew_point_c').compute(row)).toBeCloseTo(16.7, 1);
    expect(getDerived('vpd_kpa').compute(row)).toBeCloseTo(1.267, 2);
    expect(getDerived('abs_humidity_g_m3').compute(row)).toBeCloseTo(13.8, 1);
    expect(getDerived('soil_air_delta_c').compute(row)).toBeCloseTo(2.5, 10);
  });

  it('returns null when an input column is missing', () => {
    const noRh = reading('2026-08-17T06:00:00Z', { air_temp_c: 25 });
    for (const key of atmosphericKeys) {
      expect(getDerived(key).compute(noRh)).toBeNull();
    }
  });
});

describe('derived series', () => {
  it('drops rows the quantity cannot be computed for', () => {
    const series = derivedSeries(
      [
        reading('2026-08-17T06:00:00Z', { air_temp_c: 25, rh: 60 }),
        reading('2026-08-17T06:01:00Z', { air_temp_c: 25 }),
        reading('2026-08-17T06:02:00Z', { air_temp_c: 26, rh: 62 }),
      ],
      'dew_point_c',
    );

    expect(series).toHaveLength(2);
    expect(series.map((p) => p.timestamp)).toEqual([
      '2026-08-17T06:00:00Z',
      '2026-08-17T06:02:00Z',
    ]);
  });

  it('skips rows with no timestamp, which cannot be placed on an axis', () => {
    const series = derivedSeries(
      [reading(null, { air_temp_c: 25, rh: 60 })],
      'vpd_kpa',
    );
    expect(series).toEqual([]);
  });

  it('orders oldest first regardless of input order', () => {
    const series = derivedSeries(
      [
        reading('2026-08-17T06:02:00Z', { air_temp_c: 26, rh: 60 }),
        reading('2026-08-17T06:00:00Z', { air_temp_c: 25, rh: 60 }),
      ],
      'dew_point_c',
    );

    expect(series[0]?.timestamp).toBe('2026-08-17T06:00:00Z');
  });
});

describe('latest derived value', () => {
  it('reports the newest computable value with its own timestamp', () => {
    // The newest row is missing RH. Showing a dash would hide a perfectly good
    // dew point from a minute earlier; the answer is that value, labelled with
    // the instant it actually belongs to.
    const latest = latestDerived(
      [
        reading('2026-08-17T06:00:00Z', { air_temp_c: 25, rh: 60 }),
        reading('2026-08-17T06:01:00Z', { air_temp_c: 25 }),
      ],
      'dew_point_c',
    );

    expect(latest?.timestamp).toBe('2026-08-17T06:00:00Z');
    expect(latest?.value).toBeCloseTo(16.7, 1);
  });

  it('returns null rather than a zero when nothing is computable', () => {
    expect(latestDerived([], 'vpd_kpa')).toBeNull();
    expect(
      latestDerived([reading('2026-08-17T06:00:00Z')], 'vpd_kpa'),
    ).toBeNull();
  });
});
