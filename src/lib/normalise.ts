/**
 * Sheet-value normalisation.
 *
 * This is the only place raw Google Sheets values are interpreted. Everything
 * downstream sees `number | null` and ISO 8601 UTC strings, never a raw cell.
 *
 * The governing rule: a missing value and a zero are different facts. A blank
 * cell becomes `null` and renders as an em dash; a `0` stays `0` because it is a
 * real measurement. Nothing here interpolates, substitutes a default, or carries
 * the previous value forward — a moisture reading of 0 conflated with "no
 * reading" would quietly corrupt every statistic computed from it.
 */

/**
 * The field site is in Bangladesh, which is UTC+06:00 year-round with no
 * daylight saving. A datetime that arrives without a zone is a local field
 * timestamp, so it is anchored to Dhaka rather than to whatever zone the server
 * happens to run in — otherwise the same sheet would produce different times on
 * Vercel and on a laptop.
 */
export const FIELD_UTC_OFFSET = '+06:00';

/** Matches a naive datetime with no zone designator, e.g. "2026-08-17 14:30:00". */
const NAIVE_DATETIME =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/;

/** Matches a number written with proper thousands grouping, e.g. "1,234.5". */
const GROUPED_NUMBER = /^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;

/**
 * Convert a raw cell value to a finite number, or null when there is no reading.
 *
 * Returns null for: blank, whitespace-only, non-numeric text, NaN and Infinity.
 * Returns 0 for a literal zero, in every form it can arrive in.
 */
export function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  // Booleans are not measurements. Coercing true to 1 would fabricate a reading.
  if (typeof value === 'boolean') return null;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return null;

    // Only strip separators when the string is unambiguously grouped, so a
    // decimal comma is never silently reinterpreted as a thousands separator.
    const candidate = GROUPED_NUMBER.test(trimmed)
      ? trimmed.replaceAll(',', '')
      : trimmed;

    const parsed = Number(candidate);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

/**
 * Convert a raw cell value to an ISO 8601 UTC timestamp, or null.
 *
 * Accepts a Date, an ISO string with or without a zone, and a naive
 * "YYYY-MM-DD HH:mm:ss" string. Numbers are rejected: a bare number could be a
 * spreadsheet serial date, epoch seconds or epoch milliseconds, and guessing
 * between them would silently place readings decades apart.
 */
export function toIsoOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }

  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  if (trimmed === '') return null;

  const naive = NAIVE_DATETIME.exec(trimmed);
  let anchored = trimmed;

  if (naive) {
    const [, year, month, day, hour, minute, second] = naive;
    anchored = `${year}-${month}-${day}T${hour}:${minute}:${second ?? '00'}${FIELD_UTC_OFFSET}`;
  }

  const parsed = new Date(anchored);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/** Trim a text cell, treating blank as absent. */
export function toTrimmedStringOrNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return String(value);
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * Trim a text cell that must be present, falling back to a supplied default.
 * Used only for identifiers the sheet always writes, such as the row id.
 */
export function toRequiredString(value: unknown, fallback: string): string {
  return toTrimmedStringOrNull(value) ?? fallback;
}
