import { describe, expect, it } from 'vitest';
import { csvEscape, csvRow, toCsv, UTF8_BOM } from './csv';

describe('csvEscape', () => {
  it('writes a missing value as an empty cell, never as zero', () => {
    // A spreadsheet will happily average a column of zeros that were gaps.
    expect(csvEscape(null)).toBe('');
    expect(csvEscape(undefined)).toBe('');
  });

  it('writes a real zero as zero', () => {
    expect(csvEscape(0)).toBe('0');
  });

  it('leaves ordinary text alone', () => {
    expect(csvEscape('P-01')).toBe('P-01');
    expect(csvEscape('Afridi')).toBe('Afridi');
  });

  it('quotes and doubles embedded quotes', () => {
    expect(csvEscape('he said "wet"')).toBe('"he said ""wet"""');
  });

  it('quotes commas and newlines', () => {
    expect(csvEscape('one,two')).toBe('"one,two"');
    expect(csvEscape('line1\nline2')).toBe('"line1\nline2"');
  });

  it('neutralises values a spreadsheet would run as a formula', () => {
    // A note starting with a minus sign must not execute on open.
    expect(csvEscape('=SUM(A1:A9)')).toBe(`"'=SUM(A1:A9)"`);
    expect(csvEscape('+1')).toBe(`"'+1"`);
    expect(csvEscape('-note')).toBe(`"'-note"`);
    expect(csvEscape('@handle')).toBe(`"'@handle"`);
  });

  it('does not mangle a negative number', () => {
    // Numbers take the numeric path, so the formula guard never sees them.
    expect(csvEscape(-4.5)).toBe('-4.5');
  });

  it('drops a non-finite number rather than writing NaN', () => {
    expect(csvEscape(Number.NaN)).toBe('');
    expect(csvEscape(Number.POSITIVE_INFINITY)).toBe('');
  });

  it('preserves Bengali text unchanged', () => {
    expect(csvEscape('আফ্রিদি')).toBe('আফ্রিদি');
  });

  it('quotes values with significant surrounding space', () => {
    expect(csvEscape(' padded ')).toBe('" padded "');
  });
});

describe('csvRow', () => {
  it('joins fields with commas', () => {
    expect(csvRow(['a', 1, null, 'b'])).toBe('a,1,,b');
  });
});

describe('toCsv', () => {
  it('starts with a UTF-8 BOM so Excel reads Bengali correctly', () => {
    // Without it, Windows Excel opens in the system codepage and every
    // Bengali note becomes mojibake.
    const csv = toCsv(['a'], [['আফ্রিদি']]);
    expect(csv.startsWith(UTF8_BOM)).toBe(true);
  });

  it('uses CRLF line endings', () => {
    const csv = toCsv(['a', 'b'], [[1, 2]]);
    expect(csv).toBe(`${UTF8_BOM}a,b\r\n1,2\r\n`);
  });

  it('keeps column count stable when values are missing', () => {
    const csv = toCsv(['a', 'b', 'c'], [[1, null, 3]]);
    expect(csv.trimEnd().split('\r\n')[1]).toBe('1,,3');
  });

  it('writes a header-only file when there are no rows', () => {
    expect(toCsv(['a', 'b'], [])).toBe(`${UTF8_BOM}a,b\r\n`);
  });
});
