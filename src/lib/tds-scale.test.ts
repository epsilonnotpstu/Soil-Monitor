import { describe, expect, it } from 'vitest';
import type { ReferenceReading } from './schemas';
import {
  MIN_EC_FOR_SCALE,
  MIN_ROWS_FOR_SCALE,
  nearestScale,
  recoverTdsScale,
} from './tds-scale';

function reference(
  id: string,
  ec: number | null,
  tds: number | null,
): ReferenceReading {
  return {
    id,
    timestamp: '2026-08-17T06:00:00Z',
    location: 'P-01',
    sample_type: 'soil_extract_1_5',
    depth_cm: 15,
    pms_714_moisture: null,
    pcd_431_ec_us_cm: ec,
    pcd_431_tds_ppm: tds,
    pcd_431_temp_c: 28,
    salinity_meter_ppt: null,
    salinity_meter_temp_c: null,
    observer: 'Afridi',
    notes: null,
  };
}

describe('nearest published scale', () => {
  it('names the NaCl and 442 scales', () => {
    expect(nearestScale(0.5)).toBe('nacl');
    expect(nearestScale(0.7)).toBe('442');
    expect(nearestScale(0.52)).toBe('nacl');
    expect(nearestScale(0.68)).toBe('442');
  });

  it('refuses to force a factor into a scale it does not match', () => {
    // A meter may be configured with a factor this project has not catalogued.
    // Reporting the measured number unlabelled beats mislabelling it.
    expect(nearestScale(0.6)).toBeNull();
    expect(nearestScale(0.9)).toBeNull();
  });
});

describe('recovering the TDS scale from data', () => {
  it('measures the NaCl scale from consistent rows', () => {
    const result = recoverTdsScale([
      reference('2', 1000, 500),
      reference('3', 640, 320),
      reference('4', 1500, 750),
    ]);

    expect(result.status).toBe('recovered');
    if (result.status !== 'recovered') throw new Error('expected a scale');
    expect(result.k).toBeCloseTo(0.5, 10);
    expect(result.nearest).toBe('nacl');
    expect(result.n).toBe(3);
  });

  it('measures the 442 scale just as readily', () => {
    const result = recoverTdsScale([
      reference('2', 1000, 700),
      reference('3', 500, 350),
      reference('4', 250, 175),
    ]);

    if (result.status !== 'recovered') throw new Error('expected a scale');
    expect(result.k).toBeCloseTo(0.7, 10);
    expect(result.nearest).toBe('442');
  });

  it('reports insufficient rather than guessing from one row', () => {
    const result = recoverTdsScale([reference('2', 1000, 500)]);
    expect(result.status).toBe('insufficient');
    expect(result.n).toBe(1);
    expect(result.n).toBeLessThan(MIN_ROWS_FOR_SCALE);
  });

  it('reports insufficient for an empty sheet rather than a default', () => {
    // The state the app is actually in today: one test row, no real readings.
    const result = recoverTdsScale([]);
    expect(result.status).toBe('insufficient');
    expect(result.n).toBe(0);
  });

  it('ignores rows whose EC is too low for the ratio to mean anything', () => {
    const result = recoverTdsScale([
      reference('2', MIN_EC_FOR_SCALE - 1, 5),
      reference('3', 1000, 500),
      reference('4', 800, 400),
    ]);

    expect(result.status).toBe('insufficient');
    expect(result.n).toBe(2);
  });

  it('ignores rows missing either half of the pair', () => {
    const result = recoverTdsScale([
      reference('2', 1000, null),
      reference('3', null, 500),
      reference('4', 1000, 500),
    ]);

    expect(result.n).toBe(1);
    expect(result.status).toBe('insufficient');
  });

  it('flags disagreement instead of averaging it away', () => {
    // One row entered against a different meter setting. Splitting the
    // difference would produce ~0.6, which is neither scale and would be wrong
    // by 20% either way.
    const result = recoverTdsScale([
      reference('2', 1000, 500),
      reference('3', 1000, 700),
      reference('4', 1000, 500),
    ]);

    expect(result.status).toBe('inconsistent');
    if (result.status !== 'inconsistent') throw new Error('expected a flag');
    expect(result.spread).toBeCloseTo(0.2, 10);
  });

  it('survives a single mistyped digit through the median', () => {
    const result = recoverTdsScale([
      reference('2', 1000, 500),
      reference('3', 1000, 500),
      reference('4', 1000, 501),
      reference('5', 1000, 499),
    ]);

    if (result.status !== 'recovered') throw new Error('expected a scale');
    expect(result.k).toBeCloseTo(0.5, 3);
    expect(result.nearest).toBe('nacl');
  });

  it('keeps every usable row for inspection', () => {
    const result = recoverTdsScale([
      reference('2', 1000, 500),
      reference('3', 800, 400),
      reference('4', 600, 300),
    ]);

    expect(result.samples.map((s) => s.id)).toEqual(['2', '3', '4']);
    expect(result.samples[0]?.k).toBeCloseTo(0.5, 10);
  });
});
