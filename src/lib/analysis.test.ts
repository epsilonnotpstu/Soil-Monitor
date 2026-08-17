import { describe, expect, it } from 'vitest';
import {
  dailySummaries,
  dataQuality,
  diurnalProfile,
  fieldDate,
  fieldHour,
  findOutliers,
  madScale,
  median,
  percentile,
} from './analysis';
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

describe('field-local time bucketing', () => {
  it('buckets by Dhaka date, not UTC date', () => {
    // 20:00 UTC is 02:00 the next day in Dhaka. Bucketing in UTC would file
    // this reading under the wrong day and skew that day's summary.
    expect(fieldDate('2026-08-16T20:00:00Z')).toBe('2026-08-17');
    expect(fieldDate('2026-08-16T17:59:00Z')).toBe('2026-08-16');
  });

  it('buckets by Dhaka hour', () => {
    expect(fieldHour('2026-08-17T08:30:00Z')).toBe(14);
    expect(fieldHour('2026-08-16T20:00:00Z')).toBe(2);
  });
});

describe('percentile', () => {
  it('uses linear interpolation between order statistics', () => {
    // R type-7 / Excel PERCENTILE.INC on [1,2,3,4]: p25 = 1.75, p75 = 3.25.
    const sorted = [1, 2, 3, 4];
    expect(percentile(sorted, 0.25)).toBeCloseTo(1.75, 10);
    expect(percentile(sorted, 0.5)).toBeCloseTo(2.5, 10);
    expect(percentile(sorted, 0.75)).toBeCloseTo(3.25, 10);
  });

  it('handles the ends and the degenerate cases', () => {
    expect(percentile([5], 0.5)).toBe(5);
    expect(percentile([1, 2, 3], 0)).toBe(1);
    expect(percentile([1, 2, 3], 1)).toBe(3);
    expect(percentile([], 0.5)).toBeNull();
  });

  it('takes the median of an odd and an even sample', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe('robust scale', () => {
  it('scales MAD to estimate a standard deviation', () => {
    // MAD of [1,2,3,4,5] about its median 3 is 1; scaled, 1.4826.
    expect(madScale([1, 2, 3, 4, 5])).toBeCloseTo(1.4826, 4);
  });

  it('is not inflated by a wild point, unlike an SD', () => {
    // A single extreme value barely moves MAD but would blow up an SD, which
    // is how an outlier hides itself behind its own threshold.
    const clean = madScale([10, 10.1, 9.9, 10.2, 9.8]) ?? 0;
    const contaminated = madScale([10, 10.1, 9.9, 10.2, 9.8, 900]) ?? 0;
    expect(contaminated).toBeLessThan(clean * 3);
  });

  it('is zero for a constant run', () => {
    expect(madScale([0, 0, 0, 0, 0])).toBe(0);
  });
});

describe('data quality', () => {
  const readings = [
    reading('2026-08-17T04:00:00Z', { moisture: 38, soil_temp_c: 29 }),
    reading('2026-08-17T04:00:30Z', { moisture: 39 }),
    reading('2026-08-17T06:00:30Z', { moisture: 40, soil_temp_c: 30 }),
  ];

  it('counts present and missing per metric', () => {
    const [moisture, soil] = dataQuality(readings, ['moisture', 'soil_temp_c']);
    expect(moisture?.present).toBe(3);
    expect(moisture?.missing).toBe(0);
    expect(soil?.present).toBe(2);
    expect(soil?.missing).toBe(1);
    expect(soil?.missingRate).toBeCloseTo(1 / 3, 10);
  });

  it('measures the longest gap per metric, not per row', () => {
    // Soil temperature skipped the middle reading, so its own longest gap is
    // wider than the gap between rows.
    const [moisture, soil] = dataQuality(readings, ['moisture', 'soil_temp_c']);
    expect(moisture?.longestGapSeconds).toBe(7200);
    expect(soil?.longestGapSeconds).toBe(7230);
  });

  it('flags a sensor that never reported', () => {
    const [light] = dataQuality(readings, ['light_lux']);
    expect(light?.silent).toBe(true);
    expect(light?.present).toBe(0);
    expect(light?.longestGapSeconds).toBeNull();
    expect(light?.firstSeen).toBeNull();
  });

  it('counts readings per field-local day', () => {
    const [moisture] = dataQuality(readings, ['moisture']);
    expect(moisture?.perDay).toEqual([{ date: '2026-08-17', count: 3 }]);
  });

  it('reports a null missing rate rather than zero with no rows', () => {
    const [moisture] = dataQuality([], ['moisture']);
    expect(moisture?.missingRate).toBeNull();
    expect(moisture?.rows).toBe(0);
  });

  it('counts a zero as present, not missing', () => {
    const [tds] = dataQuality(
      [reading('2026-08-17T04:00:00Z', { tds_ppm: 0 })],
      ['tds_ppm'],
    );
    expect(tds?.present).toBe(1);
    expect(tds?.silent).toBe(false);
  });
});

describe('diurnal profile', () => {
  it('buckets by hour of day with an interquartile band', () => {
    const readings = [
      reading('2026-08-17T04:00:00Z', { soil_temp_c: 28 }),
      reading('2026-08-17T04:30:00Z', { soil_temp_c: 30 }),
      reading('2026-08-18T04:15:00Z', { soil_temp_c: 32 }),
    ];
    const profile = diurnalProfile(readings, 'soil_temp_c');
    const tenAm = profile.find((b) => b.hour === 10);

    expect(tenAm?.n).toBe(3);
    expect(tenAm?.mean).toBeCloseTo(30, 10);
    expect(tenAm?.median).toBe(30);
    expect(tenAm?.p25).toBe(29);
    expect(tenAm?.p75).toBe(31);
  });

  it('returns all 24 hours, with empty ones marked rather than dropped', () => {
    // A missing hour must read as no coverage, not as the curve closing over it.
    const profile = diurnalProfile(
      [reading('2026-08-17T04:00:00Z', { soil_temp_c: 28 })],
      'soil_temp_c',
    );
    expect(profile).toHaveLength(24);
    const empty = profile.find((b) => b.hour === 0);
    expect(empty?.n).toBe(0);
    expect(empty?.mean).toBeNull();
  });
});

describe('daily summaries', () => {
  it('reports min, max, mean and count per field day', () => {
    const summaries = dailySummaries(
      [
        reading('2026-08-17T04:00:00Z', { moisture: 30 }),
        reading('2026-08-17T05:00:00Z', { moisture: 40 }),
        reading('2026-08-17T06:00:00Z', { moisture: 35 }),
      ],
      'moisture',
    );

    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toMatchObject({
      date: '2026-08-17',
      count: 3,
      min: 30,
      max: 40,
    });
    expect(summaries[0]?.mean).toBeCloseTo(35, 10);
  });

  it('splits across the field-local day boundary', () => {
    const summaries = dailySummaries(
      [
        reading('2026-08-16T17:00:00Z', { moisture: 30 }),
        reading('2026-08-16T19:00:00Z', { moisture: 40 }),
      ],
      'moisture',
    );
    expect(summaries.map((s) => s.date)).toEqual(['2026-08-16', '2026-08-17']);
  });

  it('omits days with no reading rather than inventing a zero', () => {
    const summaries = dailySummaries(
      [
        reading('2026-08-17T04:00:00Z', { moisture: 30 }),
        reading('2026-08-19T04:00:00Z', { moisture: 32 }),
      ],
      'moisture',
    );
    expect(summaries.map((s) => s.date)).toEqual(['2026-08-17', '2026-08-19']);
  });
});

describe('outliers', () => {
  function series(values: number[]): EspReading[] {
    return values.map((moisture, i) =>
      reading(
        new Date(Date.parse('2026-08-17T00:00:00Z') + i * 30_000).toISOString(),
        { moisture },
      ),
    );
  }

  it('flags a point far from its neighbourhood', () => {
    const values = Array.from({ length: 21 }, (_, i) => 38 + (i % 3) * 0.1);
    values[10] = 95;

    const outliers = findOutliers(series(values), 'moisture');
    expect(outliers).toHaveLength(1);
    expect(outliers[0]?.value).toBe(95);
    expect(outliers[0]?.deviation).toBeGreaterThan(3);
  });

  it('leaves ordinary noise alone', () => {
    const values = Array.from({ length: 21 }, (_, i) => 38 + (i % 4) * 0.2);
    expect(findOutliers(series(values), 'moisture')).toHaveLength(0);
  });

  it('never flags a run of expected zeros', () => {
    // A TDS probe in air reads exact zeros. Against that run the local spread
    // is zero, so every real measurement would score as infinitely deviant.
    const readings = Array.from({ length: 21 }, (_, i) =>
      reading(
        new Date(Date.parse('2026-08-17T00:00:00Z') + i * 30_000).toISOString(),
        { tds_ppm: i === 10 ? 540 : 0 },
      ),
    );
    expect(findOutliers(readings, 'tds_ppm')).toHaveLength(0);
  });

  it('returns nothing when there are fewer readings than the window', () => {
    expect(findOutliers(series([38, 39, 95]), 'moisture')).toHaveLength(0);
  });

  it('reports the local median it compared against', () => {
    const values = Array.from({ length: 21 }, () => 38);
    values[10] = 95;
    values[3] = 38.4;
    values[15] = 37.6;

    const outliers = findOutliers(series(values), 'moisture');
    expect(outliers[0]?.localMedian).toBeCloseTo(38, 1);
  });

  it('flags rather than removes, leaving the caller the decision', () => {
    const values = Array.from({ length: 21 }, (_, i) => 38 + (i % 3) * 0.1);
    values[10] = 95;
    const input = series(values);

    findOutliers(input, 'moisture');
    // The input is untouched; nothing is deleted anywhere.
    expect(input).toHaveLength(21);
    expect(input[10]?.moisture).toBe(95);
  });
});

describe('outliers — the noise floor', () => {
  function moistureSeries(values: number[]): EspReading[] {
    return values.map((moisture, i) =>
      reading(
        new Date(Date.parse('2026-08-17T00:00:00Z') + i * 30_000).toISOString(),
        { moisture },
      ),
    );
  }

  it('ignores quantisation wobble that no instrument could resolve', () => {
    // Real P-01 data steps between 38.0 and 39.1 with nothing wrong. A 1.1 pp
    // move is far inside the PMS-714's own ±3.0 pp accuracy, so flagging it
    // would fill the review with noise — which it did before the floor existed.
    const values = Array.from({ length: 40 }, (_, i) =>
      i % 3 === 0 ? 39.1 : 38.0,
    );
    expect(findOutliers(moistureSeries(values), 'moisture')).toHaveLength(0);
  });

  it('still flags a departure larger than the floor', () => {
    const values: number[] = Array.from({ length: 40 }, (_, i) =>
      i % 3 === 0 ? 39.1 : 38.0,
    );
    values[20] = 62;
    const outliers = findOutliers(moistureSeries(values), 'moisture');
    expect(outliers).toHaveLength(1);
    expect(outliers[0]?.value).toBe(62);
  });

  it('honours an explicit floor override', () => {
    const values: number[] = Array.from({ length: 40 }, (_, i) =>
      i % 3 === 0 ? 39.1 : 38.0,
    );
    values[20] = 41;
    expect(
      findOutliers(moistureSeries(values), 'moisture', { noiseFloor: 0.5 }),
    ).not.toHaveLength(0);
  });
});
