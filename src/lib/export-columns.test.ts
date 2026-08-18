import { describe, expect, it } from 'vitest';
import { derivedMetrics } from './derived';
import { columnsFor, espColumns } from './export-columns';
import { metrics } from './metrics';
import type { EspReading } from './schemas';

function reading(overrides: Partial<EspReading> = {}): EspReading {
  return {
    id: '42',
    timestamp: '2026-08-17T06:00:00Z',
    location: 'P-01',
    moisture_raw_adc: 512,
    moisture: 38.4,
    tds_raw_adc: 0,
    tds_ppm: 0,
    rain_raw_adc: 1023,
    rain_wetness: 0,
    rain_state: 'Dry',
    soil_temp_c: 27.5,
    air_temp_c: 25,
    rh: 60,
    light_lux: null,
    ...overrides,
  };
}

describe('node export columns', () => {
  it('carries every measured metric and every derived one', () => {
    const keys = espColumns.map((c) => c.key);
    for (const metric of metrics) expect(keys).toContain(metric.key);
    for (const derived of derivedMetrics) expect(keys).toContain(derived.key);
  });

  it('marks derived headers so a reader cannot mistake them for measurements', () => {
    for (const derived of derivedMetrics) {
      const column = espColumns.find((c) => c.key === derived.key);
      expect(column?.header).toContain('derived');
      expect(column?.header).toContain(derived.unit);
    }
  });

  it('computes derived values from the row', () => {
    const row = reading();
    const get = (key: string) =>
      espColumns.find((c) => c.key === key)?.get(row) ?? null;

    expect(get('dew_point_c')).toBeCloseTo(16.7, 1);
    expect(get('vpd_kpa')).toBeCloseTo(1.267, 2);
    expect(get('abs_humidity_g_m3')).toBeCloseTo(13.8, 1);
    expect(get('soil_air_delta_c')).toBeCloseTo(2.5, 10);
  });

  it('leaves a derived cell empty when an input is missing, never zero', () => {
    const row = reading({ rh: null });
    for (const derived of derivedMetrics) {
      const column = espColumns.find((c) => c.key === derived.key);
      if (derived.inputs.includes('rh')) {
        expect(column?.get(row)).toBeNull();
      }
    }
  });

  it('keeps derived columns out of the default table view but in the file', () => {
    for (const derived of derivedMetrics) {
      const column = espColumns.find((c) => c.key === derived.key);
      expect(column?.secondary).toBe(true);
    }
    // columnsFor is what the export route uses, and it hides nothing.
    expect(columnsFor('esp').map((c) => c.key)).toContain('vpd_kpa');
  });
});
