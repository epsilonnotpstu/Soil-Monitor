import { describe, expect, it } from 'vitest';
import {
  toIsoOrNull,
  toNumberOrNull,
  toRequiredString,
  toTrimmedStringOrNull,
} from './normalise';

describe('toNumberOrNull — the missing-versus-zero distinction', () => {
  it('keeps a literal zero as zero, in every form it arrives in', () => {
    // A TDS probe in air reads 0, and moisture on dry sand can read 0. Turning
    // either into null would delete a real measurement from the analysis.
    expect(toNumberOrNull(0)).toBe(0);
    expect(toNumberOrNull('0')).toBe(0);
    expect(toNumberOrNull(' 0 ')).toBe(0);
    expect(toNumberOrNull('0.0')).toBe(0);
    expect(toNumberOrNull('-0')).toBe(-0);
  });

  it('treats an absent cell as null, never as zero', () => {
    expect(toNumberOrNull(null)).toBeNull();
    expect(toNumberOrNull(undefined)).toBeNull();
    expect(toNumberOrNull('')).toBeNull();
    expect(toNumberOrNull('   ')).toBeNull();
  });

  it('rejects non-numeric text rather than coercing it', () => {
    expect(toNumberOrNull('n/a')).toBeNull();
    expect(toNumberOrNull('--')).toBeNull();
    expect(toNumberOrNull('Dry')).toBeNull();
  });

  it('rejects booleans, which are not measurements', () => {
    // Number(true) is 1, which would fabricate a reading out of a flag.
    expect(toNumberOrNull(true)).toBeNull();
    expect(toNumberOrNull(false)).toBeNull();
  });

  it('rejects non-finite numbers', () => {
    expect(toNumberOrNull(Number.NaN)).toBeNull();
    expect(toNumberOrNull(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('parses ordinary decimals and negatives', () => {
    expect(toNumberOrNull('38.2')).toBe(38.2);
    expect(toNumberOrNull('-4.5')).toBe(-4.5);
    expect(toNumberOrNull(1023)).toBe(1023);
  });

  it('strips thousands separators only when the grouping is unambiguous', () => {
    expect(toNumberOrNull('1,234')).toBe(1234);
    expect(toNumberOrNull('12,345.6')).toBe(12345.6);
    // "1,5" is not valid thousands grouping, so it is not silently read as 15.
    expect(toNumberOrNull('1,5')).toBeNull();
  });
});

describe('toIsoOrNull', () => {
  it('passes through an ISO string with a zone', () => {
    expect(toIsoOrNull('2026-08-17T08:30:00Z')).toBe(
      '2026-08-17T08:30:00.000Z',
    );
  });

  it('anchors a naive datetime to the field zone, not the server zone', () => {
    // 14:30 in Dhaka (UTC+6) is 08:30 UTC. Reading it as server-local would
    // shift every timestamp by the deployment region's offset.
    expect(toIsoOrNull('2026-08-17 14:30:00')).toBe('2026-08-17T08:30:00.000Z');
    expect(toIsoOrNull('2026-08-17T14:30:00')).toBe('2026-08-17T08:30:00.000Z');
  });

  it('accepts a naive datetime without seconds', () => {
    expect(toIsoOrNull('2026-08-17 14:30')).toBe('2026-08-17T08:30:00.000Z');
  });

  it('accepts a Date instance', () => {
    expect(toIsoOrNull(new Date('2026-08-17T08:30:00Z'))).toBe(
      '2026-08-17T08:30:00.000Z',
    );
  });

  it('returns null for blanks and unparseable text', () => {
    expect(toIsoOrNull('')).toBeNull();
    expect(toIsoOrNull('  ')).toBeNull();
    expect(toIsoOrNull(null)).toBeNull();
    expect(toIsoOrNull('not a date')).toBeNull();
    expect(toIsoOrNull(new Date('nonsense'))).toBeNull();
  });

  it('refuses bare numbers rather than guessing an epoch', () => {
    // 45000 could be a spreadsheet serial, epoch seconds or epoch ms. Guessing
    // would place the reading anywhere from 1970 to 2093.
    expect(toIsoOrNull(45000)).toBeNull();
    expect(toIsoOrNull(1755417000000)).toBeNull();
  });
});

describe('string cells', () => {
  it('trims and treats blank as absent', () => {
    expect(toTrimmedStringOrNull('  P-01 ')).toBe('P-01');
    expect(toTrimmedStringOrNull('')).toBeNull();
    expect(toTrimmedStringOrNull('   ')).toBeNull();
    expect(toTrimmedStringOrNull(null)).toBeNull();
  });

  it('stringifies a numeric identifier cell', () => {
    expect(toTrimmedStringOrNull(42)).toBe('42');
  });

  it('falls back only where the value is structural', () => {
    expect(toRequiredString('', 'unknown')).toBe('unknown');
    expect(toRequiredString('7', 'unknown')).toBe('7');
  });
});
