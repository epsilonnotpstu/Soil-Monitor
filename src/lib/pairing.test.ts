import { describe, expect, it } from 'vitest';
import {
  overridePair,
  pairReadings,
  qualityFor,
  usablePairs,
  PAIR_MAX_SECONDS,
  PAIR_WARN_SECONDS,
} from './pairing';
import type { EspReading, ReferenceReading } from './schemas';

function node(timestamp: string, location = 'P-01'): EspReading {
  return {
    id: `n-${timestamp}`,
    timestamp,
    location,
    moisture_raw_adc: 650,
    moisture: 38,
    tds_raw_adc: 0,
    tds_ppm: 0,
    rain_raw_adc: 1013,
    rain_wetness: 0,
    rain_state: 'Dry',
    soil_temp_c: 29,
    air_temp_c: 30,
    rh: 85,
    light_lux: null,
  };
}

function ref(
  timestamp: string | null,
  location: string | null = 'P-01',
): ReferenceReading {
  return {
    id: `r-${timestamp ?? 'none'}`,
    timestamp,
    location,
    sample_type: 'soil_insitu',
    depth_cm: 10,
    pms_714_moisture: 36,
    pcd_431_ec_us_cm: null,
    pcd_431_tds_ppm: null,
    pcd_431_temp_c: null,
    salinity_meter_ppt: null,
    salinity_meter_temp_c: null,
    observer: 'Afridi',
    notes: null,
  };
}

describe('nearest-in-time matching', () => {
  it('picks the closest node reading, not merely the first', () => {
    const result = pairReadings(
      [ref('2026-08-17T10:04:00Z')],
      [
        node('2026-08-17T10:00:00Z'),
        node('2026-08-17T10:05:00Z'),
        node('2026-08-17T10:10:00Z'),
      ],
    );
    expect(result.pairs).toHaveLength(1);
    expect(result.pairs[0]?.node.timestamp).toBe('2026-08-17T10:05:00Z');
    expect(result.pairs[0]?.gapSeconds).toBe(60);
  });

  it('looks backwards as readily as forwards', () => {
    const result = pairReadings(
      [ref('2026-08-17T10:04:00Z')],
      [node('2026-08-17T10:03:00Z'), node('2026-08-17T10:09:00Z')],
    );
    expect(result.pairs[0]?.node.timestamp).toBe('2026-08-17T10:03:00Z');
  });

  it('signs the gap so the direction is recoverable', () => {
    const later = pairReadings(
      [ref('2026-08-17T10:00:00Z')],
      [node('2026-08-17T10:02:00Z')],
    );
    expect(later.pairs[0]?.signedGapSeconds).toBe(120);

    const earlier = pairReadings(
      [ref('2026-08-17T10:02:00Z')],
      [node('2026-08-17T10:00:00Z')],
    );
    expect(earlier.pairs[0]?.signedGapSeconds).toBe(-120);
    expect(earlier.pairs[0]?.gapSeconds).toBe(120);
  });

  it('finds the right match in an unsorted input', () => {
    const result = pairReadings(
      [ref('2026-08-17T10:04:00Z')],
      [
        node('2026-08-17T10:10:00Z'),
        node('2026-08-17T10:00:00Z'),
        node('2026-08-17T10:05:00Z'),
      ],
    );
    expect(result.pairs[0]?.node.timestamp).toBe('2026-08-17T10:05:00Z');
  });

  it('handles a single candidate', () => {
    const result = pairReadings(
      [ref('2026-08-17T10:04:00Z')],
      [node('2026-08-17T09:00:00Z')],
    );
    expect(result.pairs).toHaveLength(1);
    expect(result.pairs[0]?.gapSeconds).toBe(3840);
  });
});

describe('location isolation', () => {
  it('never matches across locations, even when the time is closer', () => {
    // A pair between two different plots is a fabricated comparison. Better to
    // report the reference as unpaired than to invent one.
    const result = pairReadings(
      [ref('2026-08-17T10:00:00Z', 'P-02')],
      [node('2026-08-17T10:00:00Z', 'P-01')],
    );
    expect(result.pairs).toHaveLength(0);
    expect(result.unpaired[0]?.reason).toBe('no_node_readings_at_location');
  });

  it('matches within the right location when several exist', () => {
    const result = pairReadings(
      [ref('2026-08-17T10:00:00Z', 'P-02')],
      [
        node('2026-08-17T10:00:10Z', 'P-01'),
        node('2026-08-17T10:03:00Z', 'P-02'),
      ],
    );
    expect(result.pairs[0]?.node.location).toBe('P-02');
    expect(result.pairs[0]?.gapSeconds).toBe(180);
  });
});

describe('unpairable references', () => {
  it('reports a missing location rather than guessing', () => {
    const result = pairReadings(
      [ref('2026-08-17T10:00:00Z', null)],
      [node('2026-08-17T10:00:00Z')],
    );
    expect(result.unpaired[0]?.reason).toBe('no_location');
  });

  it('reports a missing timestamp', () => {
    const result = pairReadings([ref(null)], [node('2026-08-17T10:00:00Z')]);
    expect(result.unpaired[0]?.reason).toBe('no_timestamp');
  });

  it('reports an unparseable timestamp', () => {
    const result = pairReadings(
      [ref('not a date')],
      [node('2026-08-17T10:00:00Z')],
    );
    expect(result.unpaired[0]?.reason).toBe('no_timestamp');
  });

  it('handles having no node readings at all', () => {
    const result = pairReadings([ref('2026-08-17T10:00:00Z')], []);
    expect(result.pairs).toHaveLength(0);
    expect(result.unpaired).toHaveLength(1);
  });
});

describe('pair quality', () => {
  it('calls a pair inside the warning window close', () => {
    expect(qualityFor(0)).toBe('close');
    expect(qualityFor(PAIR_WARN_SECONDS)).toBe('close');
  });

  it('calls a pair past the warning window loose', () => {
    expect(qualityFor(PAIR_WARN_SECONDS + 1)).toBe('loose');
    expect(qualityFor(PAIR_MAX_SECONDS)).toBe('loose');
  });

  it('calls a pair past the maximum distant', () => {
    expect(qualityFor(PAIR_MAX_SECONDS + 1)).toBe('distant');
  });

  it('flags a 40-minute separation, which soil moisture can outrun', () => {
    const result = pairReadings(
      [ref('2026-08-17T10:00:00Z')],
      [node('2026-08-17T10:40:00Z')],
    );
    expect(result.pairs[0]?.quality).toBe('loose');
  });

  it('excludes only distant pairs from the default fit set', () => {
    const result = pairReadings(
      [
        ref('2026-08-17T10:00:00Z'),
        ref('2026-08-17T12:00:00Z'),
        ref('2026-08-17T14:00:00Z'),
      ],
      [
        node('2026-08-17T10:00:30Z'),
        node('2026-08-17T12:30:00Z'),
        node('2026-08-17T16:00:00Z'),
      ],
    );
    expect(result.pairs.map((p) => p.quality)).toEqual([
      'close',
      'loose',
      'distant',
    ]);
    expect(usablePairs(result.pairs)).toHaveLength(2);
  });
});

describe('manual override', () => {
  it('recomputes the gap and quality for the chosen record', () => {
    const result = pairReadings(
      [ref('2026-08-17T10:00:00Z')],
      [node('2026-08-17T10:00:30Z'), node('2026-08-17T11:00:00Z')],
    );
    const original = result.pairs[0];
    expect(original?.quality).toBe('close');

    const overridden = original
      ? overridePair(original, node('2026-08-17T11:00:00Z'))
      : null;
    expect(overridden?.gapSeconds).toBe(3600);
    expect(overridden?.quality).toBe('loose');
    expect(overridden?.reference.id).toBe(original?.reference.id);
  });

  it('refuses an override with no usable timestamp', () => {
    const result = pairReadings(
      [ref('2026-08-17T10:00:00Z')],
      [node('2026-08-17T10:00:30Z')],
    );
    const original = result.pairs[0];
    const bad = { ...node('2026-08-17T10:00:00Z'), timestamp: null };
    expect(original ? overridePair(original, bad) : 'no pair').toBeNull();
  });
});

describe('scale', () => {
  it('pairs against a large node set without degrading', () => {
    // A month of readings at one per 30 s. Binary search rather than a scan.
    const nodes = Array.from({ length: 20_000 }, (_, i) =>
      node(
        new Date(Date.parse('2026-08-01T00:00:00Z') + i * 30_000).toISOString(),
      ),
    );
    const references = Array.from({ length: 50 }, (_, i) =>
      ref(
        new Date(
          Date.parse('2026-08-01T00:00:00Z') + i * 3_600_000 + 7_000,
        ).toISOString(),
      ),
    );

    const result = pairReadings(references, nodes);
    expect(result.pairs).toHaveLength(50);
    for (const pair of result.pairs) {
      expect(pair.gapSeconds).toBeLessThanOrEqual(15);
    }
  });
});
