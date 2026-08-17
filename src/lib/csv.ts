/**
 * CSV generation.
 *
 * Two rules govern everything here.
 *
 * A missing value is an empty cell — never `0`, never the text "null". The
 * whole app rests on that distinction and an export is where it would be lost
 * most quietly, because a spreadsheet will happily average a column of zeros
 * that were really gaps.
 *
 * Timestamps are written as ISO 8601 UTC rather than in the display format.
 * A file has to survive being reopened in a different locale on a different
 * machine, and "17/08/2026 14:30" does not.
 */

export type CsvValue = string | number | null | undefined;

/**
 * Quote a field if it could otherwise break the row.
 *
 * Also quotes a leading `=`, `+`, `-` or `@`, which Excel and Sheets treat as
 * the start of a formula. An observer's note beginning with a minus sign should
 * not execute as anything.
 */
export function csvEscape(value: CsvValue): string {
  if (value === null || value === undefined) return '';

  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }

  const text = value;
  const risky = /^[=+\-@\t\r]/.test(text);
  const needsQuotes = risky || /[",\n\r]/.test(text) || text !== text.trim();

  if (!needsQuotes) return text;

  // A leading apostrophe keeps a formula-looking value inert on reopen.
  const guarded = risky ? `'${text}` : text;
  return `"${guarded.replaceAll('"', '""')}"`;
}

export function csvRow(values: readonly CsvValue[]): string {
  return values.map(csvEscape).join(',');
}

/**
 * A complete CSV document.
 *
 * Prefixed with a UTF-8 byte order mark: without it Excel on Windows opens the
 * file in the system codepage and every Bengali observer name and note becomes
 * mojibake. CRLF line endings for the same reason.
 */
export const UTF8_BOM = '﻿';

export function toCsv(
  headers: readonly string[],
  rows: readonly (readonly CsvValue[])[],
): string {
  const lines = [csvRow(headers), ...rows.map(csvRow)];
  return UTF8_BOM + lines.join('\r\n') + '\r\n';
}
