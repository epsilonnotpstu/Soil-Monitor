import { describe, expect, it } from 'vitest';
import {
  chooseRelativeUnit,
  EM_DASH,
  formatDateTime,
  formatDelta,
  formatDuration,
  formatNumber,
  formatReading,
  localeWithNumerals,
} from './format';

const en = { tag: 'en-GB' } as const;
/* A second tag, only to prove the digits stay Latin whatever the locale is. */
const other = { tag: 'bn-BD' } as const;

describe('missing values', () => {
  it('renders an em dash, never a zero', () => {
    expect(formatNumber(null, en)).toBe(EM_DASH);
    expect(formatNumber(undefined, en)).toBe(EM_DASH);
    expect(formatNumber(Number.NaN, en)).toBe(EM_DASH);
    expect(formatReading(null, 1, en)).toBe(EM_DASH);
    expect(formatDateTime(null, en)).toBe(EM_DASH);
  });

  it('renders a real zero as a zero', () => {
    // A TDS probe in air reads 0. It must not look like a missing reading.
    expect(formatReading(0, 1, en)).toBe('0.0');
    expect(formatReading(0, 0, en)).toBe('0');
    expect(formatNumber(0, en)).toBe('0');
  });
});

describe('numeral systems', () => {
  it('pins the numbering system to Latin', () => {
    expect(localeWithNumerals('en-GB')).toBe('en-GB-u-nu-latn');
    expect(localeWithNumerals('bn-BD')).toBe('bn-BD-u-nu-latn');
  });

  it('keeps Latin digits whatever the locale would default to', () => {
    // Every number in this app sits in a card, an axis or a table column, and
    // the numeric treatment depends on digits holding their column.
    expect(formatReading(38.2, 1, other)).toBe('38.2');
    expect(formatReading(38.2, 1, en)).toBe('38.2');
  });
});

describe('precision', () => {
  it('pads to the metric precision so columns do not jitter', () => {
    expect(formatReading(7, 1, en)).toBe('7.0');
    expect(formatReading(7.25, 1, en)).toBe('7.3');
    expect(formatReading(1234, 0, en)).toBe('1234');
  });

  it('does not group thousands, which would misalign a numeric column', () => {
    expect(formatNumber(12345, en)).toBe('12345');
  });
});

describe('deltas', () => {
  it('shows an explicit sign for a rise and a fall', () => {
    expect(formatDelta(1.5, 1, en)).toBe('+1.5');
    expect(formatDelta(-1.5, 1, en)).toBe('-1.5');
  });

  it('shows no sign for no change', () => {
    expect(formatDelta(0, 1, en)).toBe('0.0');
  });
});

describe('formatDuration', () => {
  it('keeps the unit word, so a sentence reads correctly', () => {
    // Regression: stripping "ago" off a RelativeTimeFormat result removed the
    // whole " hours ago" literal, producing "the newest reading is 10 old".
    expect(formatDuration(36_000, en)).toBe('10 hours');
    expect(formatDuration(120, en)).toBe('2 minutes');
    expect(formatDuration(45, en)).toBe('45 seconds');
    expect(formatDuration(172_800, en)).toBe('2 days');
  });

  it('carries no "ago", which the caller supplies in its own sentence', () => {
    expect(formatDuration(36_000, en)).not.toContain('ago');
  });

  it('localises the unit into Bengali', () => {
    expect(formatDuration(36_000, other)).not.toBe('10 hours');
    expect(formatDuration(36_000, other)).toMatch(/10/);
  });
});

describe('relative units', () => {
  it('picks the largest unit that still reads as at least one', () => {
    expect(chooseRelativeUnit(45)).toEqual({ unit: 'second', value: 45 });
    expect(chooseRelativeUnit(120)).toEqual({ unit: 'minute', value: 2 });
    expect(chooseRelativeUnit(7200)).toEqual({ unit: 'hour', value: 2 });
    expect(chooseRelativeUnit(172800)).toEqual({ unit: 'day', value: 2 });
  });

  it('crosses each boundary at the right place', () => {
    expect(chooseRelativeUnit(59).unit).toBe('second');
    expect(chooseRelativeUnit(60).unit).toBe('minute');
    expect(chooseRelativeUnit(3599).unit).toBe('minute');
    expect(chooseRelativeUnit(3600).unit).toBe('hour');
    expect(chooseRelativeUnit(86399).unit).toBe('hour');
    expect(chooseRelativeUnit(86400).unit).toBe('day');
  });
});

describe('timestamps', () => {
  it('renders in field time, not the viewer timezone', () => {
    // 08:30 UTC is 14:30 in Dhaka. The observer's notes say 14:30, so the app
    // must say 14:30 regardless of where it is being read.
    const formatted = formatDateTime('2026-08-17T08:30:00Z', en, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    expect(formatted).toBe('14:30');
  });

  it('returns an em dash for an unparseable timestamp', () => {
    expect(formatDateTime('not a date', en)).toBe(EM_DASH);
  });
});
