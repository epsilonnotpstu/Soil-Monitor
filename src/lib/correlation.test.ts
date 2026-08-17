import { describe, expect, it } from 'vitest';
import {
  correlationMatrix,
  coverage,
  crossCorrelation,
  hourlyMeans,
  peakLag,
} from './correlation';
import type { EspReading } from './schemas';

function reading(
  timestamp: string,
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

describe('correlation matrix', () => {
  const readings = [
    reading('2026-08-17T00:00:00Z', { soil_temp_c: 20, air_temp_c: 25 }),
    reading('2026-08-17T01:00:00Z', { soil_temp_c: 22, air_temp_c: 27 }),
    reading('2026-08-17T02:00:00Z', { soil_temp_c: 24, air_temp_c: 29 }),
    reading('2026-08-17T03:00:00Z', { soil_temp_c: 26, air_temp_c: 31 }),
  ];

  it('is 1 on the diagonal', () => {
    const cells = correlationMatrix(readings, ['soil_temp_c']);
    expect(cells[0]?.r).toBeCloseTo(1, 10);
  });

  it('finds a perfect relationship', () => {
    const cells = correlationMatrix(readings, ['soil_temp_c', 'air_temp_c']);
    const cell = cells.find(
      (c) => c.a === 'soil_temp_c' && c.b === 'air_temp_c',
    );
    expect(cell?.r).toBeCloseTo(1, 10);
    expect(cell?.n).toBe(4);
  });

  it('is symmetric', () => {
    const cells = correlationMatrix(readings, ['soil_temp_c', 'air_temp_c']);
    const ab = cells.find((c) => c.a === 'soil_temp_c' && c.b === 'air_temp_c');
    const ba = cells.find((c) => c.a === 'air_temp_c' && c.b === 'soil_temp_c');
    expect(ab?.r).toBeCloseTo(ba?.r ?? 0, 10);
  });

  it('is pairwise complete, so a dead sensor does not empty the matrix', () => {
    // Listwise deletion would drop every row here, because light never
    // reports, and the whole matrix would come back empty.
    const cells = correlationMatrix(readings, [
      'soil_temp_c',
      'air_temp_c',
      'light_lux',
    ]);
    const good = cells.find(
      (c) => c.a === 'soil_temp_c' && c.b === 'air_temp_c',
    );
    const dead = cells.find(
      (c) => c.a === 'soil_temp_c' && c.b === 'light_lux',
    );

    expect(good?.n).toBe(4);
    expect(dead?.n).toBe(0);
    expect(dead?.r).toBeNull();
  });

  it('reports n per cell, since each pair has its own coverage', () => {
    const mixed = [
      ...readings,
      reading('2026-08-17T04:00:00Z', { soil_temp_c: 28 }),
    ];
    const cells = correlationMatrix(mixed, ['soil_temp_c', 'air_temp_c']);
    expect(
      cells.find((c) => c.a === 'soil_temp_c' && c.b === 'soil_temp_c')?.n,
    ).toBe(5);
    expect(
      cells.find((c) => c.a === 'soil_temp_c' && c.b === 'air_temp_c')?.n,
    ).toBe(4);
  });

  it('returns null, not zero, when a metric never varies', () => {
    const flat = [
      reading('2026-08-17T00:00:00Z', { soil_temp_c: 20, rh: 80 }),
      reading('2026-08-17T01:00:00Z', { soil_temp_c: 20, rh: 82 }),
      reading('2026-08-17T02:00:00Z', { soil_temp_c: 20, rh: 84 }),
    ];
    const cell = correlationMatrix(flat, ['soil_temp_c', 'rh']).find(
      (c) => c.a === 'soil_temp_c' && c.b === 'rh',
    );
    expect(cell?.r).toBeNull();
  });

  it('needs at least three pairs before claiming a coefficient', () => {
    const two = readings.slice(0, 2);
    const cell = correlationMatrix(two, ['soil_temp_c', 'air_temp_c']).find(
      (c) => c.a === 'soil_temp_c' && c.b === 'air_temp_c',
    );
    // Two points always correlate perfectly, which is meaningless.
    expect(cell?.r).toBeNull();
    expect(cell?.n).toBe(2);
  });
});

describe('hourly resampling', () => {
  it('averages readings within an hour', () => {
    const means = hourlyMeans(
      [
        reading('2026-08-17T00:10:00Z', { soil_temp_c: 20 }),
        reading('2026-08-17T00:50:00Z', { soil_temp_c: 22 }),
        reading('2026-08-17T01:10:00Z', { soil_temp_c: 30 }),
      ],
      'soil_temp_c',
    );
    expect(means.size).toBe(2);
    expect([...means.values()][0]).toBeCloseTo(21, 10);
  });

  it('omits hours with no readings rather than zero-filling', () => {
    // Zero-filling would feed invented values straight into the lag analysis.
    const means = hourlyMeans(
      [
        reading('2026-08-17T00:00:00Z', { soil_temp_c: 20 }),
        reading('2026-08-17T05:00:00Z', { soil_temp_c: 25 }),
      ],
      'soil_temp_c',
    );
    expect(means.size).toBe(2);
  });
});

describe('soil versus air temperature lag', () => {
  /** Air follows a daily cycle; soil follows it `lag` hours later, damped. */
  function lagged(lagHours: number, hours = 96): EspReading[] {
    return Array.from({ length: hours }, (_, h) => {
      const air = 30 + 5 * Math.sin((2 * Math.PI * h) / 24);
      const soil = 29 + 2 * Math.sin((2 * Math.PI * (h - lagHours)) / 24);
      return reading(
        new Date(
          Date.parse('2026-08-01T00:00:00Z') + h * 3_600_000,
        ).toISOString(),
        { air_temp_c: air, soil_temp_c: soil },
      );
    });
  }

  it('recovers a known lag', () => {
    // Soil lags air by 3 h here. Positive lag means the first argument lags the
    // second, so the peak must land at +3.
    const points = crossCorrelation(lagged(3), 'soil_temp_c', 'air_temp_c', 12);
    const peak = peakLag(points);
    expect(peak?.lagHours).toBe(3);
    expect(peak?.r).toBeGreaterThan(0.99);
  });

  it('reverses sign when the arguments are swapped', () => {
    // air leads soil, so air-versus-soil must peak at -3.
    const points = crossCorrelation(lagged(3), 'air_temp_c', 'soil_temp_c', 12);
    expect(peakLag(points)?.lagHours).toBe(-3);
  });

  it('reports a zero lag when the two move together', () => {
    const points = crossCorrelation(lagged(0), 'soil_temp_c', 'air_temp_c', 12);
    expect(peakLag(points)?.lagHours).toBe(0);
  });

  it('returns a symmetric range of lags', () => {
    const points = crossCorrelation(lagged(3), 'soil_temp_c', 'air_temp_c', 6);
    expect(points).toHaveLength(13);
    expect(points[0]?.lagHours).toBe(-6);
    expect(points[12]?.lagHours).toBe(6);
  });

  it('reports fewer overlapping hours at larger lags', () => {
    const points = crossCorrelation(
      lagged(3, 48),
      'soil_temp_c',
      'air_temp_c',
      12,
    );
    const centre = points.find((p) => p.lagHours === 0);
    const edge = points.find((p) => p.lagHours === 12);
    expect(centre?.n).toBeGreaterThan(edge?.n ?? 0);
  });

  it('ignores lags with too little overlap to mean anything', () => {
    const points = crossCorrelation(
      lagged(3, 14),
      'soil_temp_c',
      'air_temp_c',
      12,
    );
    const peak = peakLag(points, 12);
    // Every lag here is thin; a peak built on three hours is noise.
    expect(peak === null || peak.n >= 12).toBe(true);
  });
});

describe('coverage', () => {
  it('counts distinct field days and hours', () => {
    const result = coverage([
      reading('2026-08-17T04:00:00Z', { moisture: 30 }),
      reading('2026-08-17T05:00:00Z', { moisture: 31 }),
      reading('2026-08-18T04:00:00Z', { moisture: 32 }),
    ]);
    expect(result.days).toBe(2);
    expect(result.hoursOfDay).toBe(2);
    expect(result.rows).toBe(3);
  });
});
