import { describe, expect, it } from 'vitest';
import type { EspReading } from './schemas';
import { findSpells } from './wet-spells';

function reading(
  timestamp: string,
  rain_state: string | null,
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
    rain_state,
    soil_temp_c: null,
    air_temp_c: null,
    rh: null,
    light_lux: null,
  };
}

/** Readings every 60 s from a base instant, one per state given. */
function series(base: string, states: (string | null)[]): EspReading[] {
  const start = Date.parse(base);
  return states.map((state, index) =>
    reading(new Date(start + index * 60_000).toISOString(), state),
  );
}

describe('spell detection', () => {
  it('finds one dry spell and one wet spell in a simple run', () => {
    const summary = findSpells(
      series('2026-08-17T06:00:00Z', [
        'Dry',
        'Dry',
        'Wet',
        'Wet',
        'Wet',
        'Dry',
      ]),
    );

    expect(summary.drySpells).toBe(2);
    expect(summary.wetSpells).toBe(1);
    expect(summary.longestWet?.readings).toBe(3);
    expect(summary.longestWet?.seconds).toBe(120);
  });

  it('treats Damp and Wet as the same wet spell', () => {
    const summary = findSpells(
      series('2026-08-17T06:00:00Z', ['Damp', 'Wet', 'Damp']),
    );

    expect(summary.wetSpells).toBe(1);
    expect(summary.spells).toHaveLength(1);
    expect(summary.longestWet?.readings).toBe(3);
  });

  it('breaks a spell across a gap rather than claiming the hole', () => {
    // Two wet readings six hours apart. The surface may have dried and rewet a
    // dozen times in between; asserting one long wet spell would invent it.
    const summary = findSpells([
      reading('2026-08-17T06:00:00Z', 'Wet'),
      reading('2026-08-17T12:00:00Z', 'Wet'),
    ]);

    expect(summary.wetSpells).toBe(2);
    expect(summary.longestWet?.seconds).toBe(0);
  });

  it('excludes unobserved time from the denominator', () => {
    const summary = findSpells([
      reading('2026-08-17T06:00:00Z', 'Wet'),
      reading('2026-08-17T06:01:00Z', 'Wet'),
      // Six-hour hole — never observed, never counted.
      reading('2026-08-17T12:00:00Z', 'Dry'),
      reading('2026-08-17T12:01:00Z', 'Dry'),
    ]);

    expect(summary.observedSeconds).toBe(120);
    expect(summary.wetSeconds).toBe(60);
    expect(summary.drySeconds).toBe(60);
    expect(summary.wetFraction).toBeCloseTo(0.5, 10);
  });

  it('never treats a missing state as dry', () => {
    const summary = findSpells(
      series('2026-08-17T06:00:00Z', ['Dry', null, 'Dry']),
    );

    // Two separate dry spells, not one, and the blank contributes to neither.
    expect(summary.drySpells).toBe(2);
    expect(summary.wetSpells).toBe(0);
    expect(summary.drySeconds).toBe(0);
  });

  it('ignores an unrecognised label rather than bucketing it', () => {
    const summary = findSpells(
      series('2026-08-17T06:00:00Z', ['Dry', 'Soaked', 'Dry']),
    );

    expect(summary.drySpells).toBe(2);
    expect(summary.wetSpells).toBe(0);
  });

  it('orders readings by time before running', () => {
    const shuffled = [
      reading('2026-08-17T06:02:00Z', 'Wet'),
      reading('2026-08-17T06:00:00Z', 'Wet'),
      reading('2026-08-17T06:01:00Z', 'Wet'),
    ];

    const summary = findSpells(shuffled);
    expect(summary.wetSpells).toBe(1);
    expect(summary.longestWet?.seconds).toBe(120);
  });

  it('skips rows with no usable timestamp', () => {
    const summary = findSpells([
      { ...reading('2026-08-17T06:00:00Z', 'Wet'), timestamp: null },
      reading('2026-08-17T06:01:00Z', 'Wet'),
    ]);

    expect(summary.wetSpells).toBe(1);
    expect(summary.longestWet?.readings).toBe(1);
  });

  it('returns an empty summary rather than zeros for no data', () => {
    const summary = findSpells([]);
    expect(summary.spells).toEqual([]);
    expect(summary.longestWet).toBeNull();
    expect(summary.longestDry).toBeNull();
    // Null, not 0 — nothing was observed, so there is no fraction to report.
    expect(summary.wetFraction).toBeNull();
  });
});
