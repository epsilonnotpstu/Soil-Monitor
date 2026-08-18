import { describe, expect, it } from 'vitest';
import {
  METER_TEMP_TOLERANCE_C,
  penAgreement,
  temperatureDisagreements,
} from './meter-agreement';
import type { ReferenceReading } from './schemas';

function reference(
  id: string,
  overrides: Partial<ReferenceReading> = {},
): ReferenceReading {
  return {
    id,
    timestamp: '2026-08-17T06:00:00Z',
    location: 'P-01',
    sample_type: 'pond_water',
    depth_cm: null,
    pms_714_moisture: null,
    pcd_431_ec_us_cm: null,
    pcd_431_tds_ppm: null,
    pcd_431_temp_c: null,
    salinity_meter_ppt: null,
    salinity_meter_temp_c: null,
    observer: 'Afridi',
    notes: null,
    ...overrides,
  };
}

describe('salinity pen against the PCD-431', () => {
  it('derives ppt from EC at the stated scale', () => {
    const result = penAgreement(
      [reference('2', { pcd_431_ec_us_cm: 20000, salinity_meter_ppt: 10 })],
      'nacl',
    );

    // 20000 µS/cm × 0.5 / 1000 = 10 ppt.
    expect(result.samples[0]?.derivedPpt).toBeCloseTo(10, 10);
    expect(result.summary?.n).toBe(1);
  });

  it('changes its answer with the scale, as every TDS figure does', () => {
    const rows = [
      reference('2', { pcd_431_ec_us_cm: 20000, salinity_meter_ppt: 10 }),
    ];
    const nacl = penAgreement(rows, 'nacl');
    const scale442 = penAgreement(rows, '442');

    expect(nacl.samples[0]?.derivedPpt).toBeCloseTo(10, 10);
    expect(scale442.samples[0]?.derivedPpt).toBeCloseTo(14, 10);
  });

  it('excludes readings below the pen calibrated span by default, and counts them', () => {
    const result = penAgreement(
      [
        // 0.3 ppt — far below P1 = 7 ppt, where the pen extrapolates.
        reference('2', { pcd_431_ec_us_cm: 600, salinity_meter_ppt: 0.3 }),
        reference('3', { pcd_431_ec_us_cm: 20000, salinity_meter_ppt: 10 }),
      ],
      'nacl',
    );

    expect(result.samples).toHaveLength(2);
    expect(result.excludedBelowSpan).toBe(1);
    expect(result.summary?.n).toBe(1);
  });

  it('includes them on request rather than blocking them', () => {
    const result = penAgreement(
      [
        reference('2', { pcd_431_ec_us_cm: 600, salinity_meter_ppt: 0.3 }),
        reference('3', { pcd_431_ec_us_cm: 20000, salinity_meter_ppt: 10 }),
      ],
      'nacl',
      { includeBelowSpan: true },
    );

    expect(result.excludedBelowSpan).toBe(0);
    expect(result.summary?.n).toBe(2);
  });

  it('fits the PCD-431 as predictor, not the pen', () => {
    // Pen reads exactly double the derived value. Fitting pen against PCD-431
    // gives slope 2; fitting the other way would give 0.5 and be plotted
    // against the wrong axis.
    const result = penAgreement(
      [
        reference('2', { pcd_431_ec_us_cm: 20000, salinity_meter_ppt: 20 }),
        reference('3', { pcd_431_ec_us_cm: 40000, salinity_meter_ppt: 40 }),
        reference('4', { pcd_431_ec_us_cm: 60000, salinity_meter_ppt: 60 }),
      ],
      'nacl',
    );

    expect(result.summary?.slope).toBeCloseTo(2, 6);
  });

  it('reports no statistics rather than zeros when nothing is usable', () => {
    const result = penAgreement([reference('2')], 'nacl');

    expect(result.samples).toEqual([]);
    expect(result.summary).toBeNull();
    expect(result.agreement).toBeNull();
  });

  it('skips rows missing either instrument', () => {
    const result = penAgreement(
      [
        reference('2', { pcd_431_ec_us_cm: 20000 }),
        reference('3', { salinity_meter_ppt: 10 }),
      ],
      'nacl',
    );

    expect(result.samples).toEqual([]);
  });
});

describe('meter temperature cross-check', () => {
  it('flags a row where the two meters disagree', () => {
    const flagged = temperatureDisagreements([
      reference('2', { pcd_431_temp_c: 28, salinity_meter_temp_c: 33 }),
    ]);

    expect(flagged).toHaveLength(1);
    expect(flagged[0]?.differenceC).toBeCloseTo(5, 10);
  });

  it('leaves ordinary agreement alone', () => {
    const flagged = temperatureDisagreements([
      reference('2', { pcd_431_temp_c: 28, salinity_meter_temp_c: 29 }),
      reference('3', {
        pcd_431_temp_c: 28,
        salinity_meter_temp_c: 28 + METER_TEMP_TOLERANCE_C,
      }),
    ]);

    expect(flagged).toEqual([]);
  });

  it('needs both temperatures, and never assumes a missing one', () => {
    const flagged = temperatureDisagreements([
      reference('2', { pcd_431_temp_c: 28 }),
      reference('3', { salinity_meter_temp_c: 40 }),
    ]);

    expect(flagged).toEqual([]);
  });
});
