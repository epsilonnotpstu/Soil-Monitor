import { describe, expect, it } from 'vitest';
import type { EspReading } from './schemas';
import {
  buildChartRows,
  hasAnyValue,
  longestGapSeconds,
  niceDomain,
  rangeFromIso,
  snapshot,
  valueDomain,
} from './series';

function reading(
  timestamp: string,
  overrides: Partial<EspReading> = {},
): EspReading {
  return {
    id: timestamp,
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

describe('buildChartRows — gaps are gaps', () => {
  it('keeps a continuous run continuous', () => {
    const rows = buildChartRows(
      [
        reading('2026-08-17T00:00:00Z', { moisture: 38 }),
        reading('2026-08-17T00:00:30Z', { moisture: 39 }),
        reading('2026-08-17T00:01:00Z', { moisture: 40 }),
      ],
      ['moisture'],
    );
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.moisture !== null)).toBe(true);
  });

  it('inserts a null break across a multi-hour hole', () => {
    // The node was unpowered between these two readings. Joining them with a
    // straight line would draw six hours of moisture that was never measured.
    const rows = buildChartRows(
      [
        reading('2026-08-17T00:00:00Z', { moisture: 38 }),
        reading('2026-08-17T06:00:00Z', { moisture: 20 }),
      ],
      ['moisture'],
    );

    expect(rows).toHaveLength(3);
    expect(rows[0]?.moisture).toBe(38);
    expect(rows[1]?.moisture).toBeNull();
    expect(rows[2]?.moisture).toBe(20);
  });

  it('places the break between the two readings, not on top of either', () => {
    const rows = buildChartRows(
      [
        reading('2026-08-17T00:00:00Z', { moisture: 38 }),
        reading('2026-08-17T06:00:00Z', { moisture: 20 }),
      ],
      ['moisture'],
    );
    const start = Date.parse('2026-08-17T00:00:00Z');
    const end = Date.parse('2026-08-17T06:00:00Z');
    expect(rows[1]?.t).toBeGreaterThan(start);
    expect(rows[1]?.t).toBeLessThan(end);
  });

  it('does not break for an interval inside the tolerance', () => {
    const rows = buildChartRows(
      [
        reading('2026-08-17T00:00:00Z', { moisture: 38 }),
        reading('2026-08-17T00:04:00Z', { moisture: 39 }),
      ],
      ['moisture'],
      300,
    );
    expect(rows).toHaveLength(2);
  });

  it('breaks every series at the hole, not only the one being viewed', () => {
    const rows = buildChartRows(
      [
        reading('2026-08-17T00:00:00Z', { moisture: 38, rh: 80 }),
        reading('2026-08-17T06:00:00Z', { moisture: 20, rh: 60 }),
      ],
      ['moisture', 'rh'],
    );
    expect(rows[1]?.moisture).toBeNull();
    expect(rows[1]?.rh).toBeNull();
  });

  it('preserves a real zero rather than treating it as a hole', () => {
    // TDS reads 0 with the probe in air. That is a measurement.
    const rows = buildChartRows(
      [
        reading('2026-08-17T00:00:00Z', { tds_ppm: 0 }),
        reading('2026-08-17T00:00:30Z', { tds_ppm: 0 }),
      ],
      ['tds_ppm'],
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]?.tds_ppm).toBe(0);
    expect(rows[1]?.tds_ppm).toBe(0);
  });

  it('sorts out-of-order readings before looking for gaps', () => {
    const rows = buildChartRows(
      [
        reading('2026-08-17T00:01:00Z', { moisture: 40 }),
        reading('2026-08-17T00:00:00Z', { moisture: 38 }),
      ],
      ['moisture'],
    );
    expect(rows.map((r) => r.moisture)).toEqual([38, 40]);
  });

  it('drops readings with no usable timestamp', () => {
    const rows = buildChartRows(
      [
        reading('2026-08-17T00:00:00Z', { moisture: 38 }),
        { ...reading('x'), timestamp: null },
      ],
      ['moisture'],
    );
    expect(rows).toHaveLength(1);
  });

  it('returns nothing for no readings, rather than a zero point', () => {
    expect(buildChartRows([], ['moisture'])).toEqual([]);
  });
});

describe('longestGapSeconds', () => {
  it('reports the largest interval', () => {
    expect(
      longestGapSeconds([
        reading('2026-08-17T00:00:00Z'),
        reading('2026-08-17T00:00:30Z'),
        reading('2026-08-17T02:00:30Z'),
      ]),
    ).toBe(7200);
  });

  it('is null when there is nothing to compare', () => {
    expect(longestGapSeconds([])).toBeNull();
    expect(longestGapSeconds([reading('2026-08-17T00:00:00Z')])).toBeNull();
  });
});

describe('snapshot', () => {
  it('takes the newest value and the change from the one before it', () => {
    const result = snapshot(
      [
        reading('2026-08-17T00:00:00Z', { moisture: 38 }),
        reading('2026-08-17T00:00:30Z', { moisture: 40.5 }),
      ],
      'moisture',
    );
    expect(result.value).toBe(40.5);
    expect(result.at).toBe('2026-08-17T00:00:30Z');
    expect(result.delta).toBeCloseTo(2.5, 10);
  });

  it('skips a dropped sample when looking back', () => {
    const result = snapshot(
      [
        reading('2026-08-17T00:00:00Z', { moisture: 38 }),
        reading('2026-08-17T00:00:30Z', { moisture: null }),
        reading('2026-08-17T00:01:00Z', { moisture: 40 }),
      ],
      'moisture',
    );
    expect(result.value).toBe(40);
    expect(result.delta).toBe(2);
  });

  it('reports no delta rather than zero when there is no earlier value', () => {
    // Zero would claim the reading is unchanged, which is a different fact.
    const result = snapshot(
      [reading('2026-08-17T00:00:00Z', { moisture: 38 })],
      'moisture',
    );
    expect(result.value).toBe(38);
    expect(result.delta).toBeNull();
  });

  it('reports nothing at all for a metric that never returned a value', () => {
    const result = snapshot(
      [reading('2026-08-17T00:00:00Z', { moisture: 38 })],
      'light_lux',
    );
    expect(result.value).toBeNull();
    expect(result.at).toBeNull();
    expect(result.delta).toBeNull();
  });

  it('treats a zero as a value, not as absence', () => {
    const result = snapshot(
      [
        reading('2026-08-17T00:00:00Z', { tds_ppm: 5 }),
        reading('2026-08-17T00:00:30Z', { tds_ppm: 0 }),
      ],
      'tds_ppm',
    );
    expect(result.value).toBe(0);
    expect(result.delta).toBe(-5);
  });
});

describe('hasAnyValue', () => {
  it('is false for a sensor that has never reported', () => {
    expect(
      hasAnyValue(
        [reading('2026-08-17T00:00:00Z', { moisture: 38 })],
        'light_lux',
      ),
    ).toBe(false);
  });

  it('is true for a run of zeros', () => {
    expect(
      hasAnyValue([reading('2026-08-17T00:00:00Z', { tds_ppm: 0 })], 'tds_ppm'),
    ).toBe(true);
  });
});

describe('valueDomain', () => {
  it('pads a normal spread', () => {
    const domain = valueDomain([10, 20], 0.1);
    expect(domain).toEqual([9, 21]);
  });

  it('gives a flat series a visible band instead of a zero-height axis', () => {
    const domain = valueDomain([20, 20]);
    expect(domain?.[0]).toBeLessThan(20);
    expect(domain?.[1]).toBeGreaterThan(20);
  });

  it('returns null when there is nothing to plot', () => {
    // An axis from 0 to 1 under a sensor that never reported would imply a
    // measurement of zero.
    expect(valueDomain([])).toBeNull();
    expect(valueDomain([null, null])).toBeNull();
  });

  it('ignores nulls when computing bounds', () => {
    expect(valueDomain([null, 10, null, 20, null], 0.1)).toEqual([9, 21]);
  });

  it('never pads below a physical floor', () => {
    // A TDS axis labelled "-46 ppm" describes a reading that cannot exist.
    expect(valueDomain([0, 554], 0.08, 0)?.[0]).toBe(0);
    // Padding of 4 would take this to -2.
    expect(valueDomain([2, 10], 0.5, 0)?.[0]).toBe(0);
  });

  it('leaves padding alone when it stays above the floor', () => {
    expect(valueDomain([5, 10], 0.5, 0)).toEqual([2.5, 12.5]);
  });

  it('still pads downward where the quantity can go negative', () => {
    // Soil temperature has no floor of zero.
    expect(valueDomain([10, 20], 0.1, null)).toEqual([9, 21]);
  });

  it('clamps a flat series at the floor too', () => {
    expect(valueDomain([0, 0], 0.08, 0)?.[0]).toBe(0);
  });
});

describe('rangeFromIso', () => {
  it('subtracts the right window', () => {
    const now = Date.parse('2026-08-17T12:00:00Z');
    expect(rangeFromIso('1h', now)).toBe('2026-08-17T11:00:00.000Z');
    expect(rangeFromIso('24h', now)).toBe('2026-08-16T12:00:00.000Z');
    expect(rangeFromIso('7d', now)).toBe('2026-08-10T12:00:00.000Z');
    expect(rangeFromIso('30d', now)).toBe('2026-07-18T12:00:00.000Z');
  });
});

describe('niceDomain', () => {
  it('snaps to round numbers and evenly spaced ticks', () => {
    // Deriving ticks from a raw data domain gave 0.8 / 0.5 / 0.1 / -0.4.
    const result = niceDomain(-0.78, 0.82, 5);
    expect(result?.domain).toEqual([-1, 1]);
    expect(result?.ticks).toEqual([-1, -0.5, 0, 0.5, 1]);
  });

  it('always contains the data it was given', () => {
    for (const [min, max] of [
      [-0.199, 3.332],
      [21, 46.3],
      [0, 554],
      [28.4, 29.9],
    ] as const) {
      const result = niceDomain(min, max);
      expect(result?.domain[0]).toBeLessThanOrEqual(min);
      expect(result?.domain[1]).toBeGreaterThanOrEqual(max);
    }
  });

  it('spaces ticks evenly', () => {
    const ticks = niceDomain(-0.199, 3.332)?.ticks ?? [];
    expect(ticks.length).toBeGreaterThan(2);
    const gaps = ticks.slice(1).map((t, i) => t - (ticks[i] ?? 0));
    for (const gap of gaps) {
      expect(gap).toBeCloseTo(gaps[0] ?? 0, 8);
    }
  });

  it('does not emit floating point noise in the labels', () => {
    // 0.1 steps accumulate binary error; 0.30000000000000004 on an axis reads
    // as a bug.
    const ticks = niceDomain(0, 0.5, 5)?.ticks ?? [];
    for (const tick of ticks) {
      expect(String(tick).length).toBeLessThan(6);
    }
  });

  it('handles a flat series without collapsing', () => {
    const result = niceDomain(29.6, 29.6);
    expect(result).not.toBeNull();
    expect(result?.domain[0]).toBeLessThan(29.6);
    expect(result?.domain[1]).toBeGreaterThan(29.6);
  });

  it('returns null for non-finite input rather than an invented axis', () => {
    expect(niceDomain(Number.NaN, 1)).toBeNull();
    expect(niceDomain(0, Number.POSITIVE_INFINITY)).toBeNull();
  });
});
