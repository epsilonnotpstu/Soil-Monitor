/**
 * Display formatting.
 *
 * Pure functions with an explicit locale so they can be unit tested without a
 * React tree. Nothing here decides what a value means — it only decides how it
 * is written down.
 */

/**
 * The em dash is the only thing a missing reading is ever rendered as.
 *
 * Never a zero, never a blank, never the previous value. A zero moisture reading
 * is a real measurement and must be visually distinct from "the sensor did not
 * report".
 */
export const EM_DASH = '—';

/**
 * Digits are pinned to Latin rather than left to the locale's default.
 *
 * Every number in this app sits in a card, an axis or a table column, and the
 * whole numeric treatment depends on digits holding their column as values
 * update. Pinning the numbering system means a change of locale can never
 * silently change digit widths underneath that.
 */
export function localeWithNumerals(tag: string): string {
  return `${tag}-u-nu-latn`;
}

export type FormatContext = {
  tag: string;
};

export function formatNumber(
  value: number | null | undefined,
  context: FormatContext,
  options: Intl.NumberFormatOptions = {},
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return EM_DASH;
  }

  return new Intl.NumberFormat(localeWithNumerals(context.tag), {
    useGrouping: false,
    ...options,
  }).format(value);
}

/** A measured value at its metric's declared precision. */
export function formatReading(
  value: number | null | undefined,
  precision: number,
  context: FormatContext,
): string {
  return formatNumber(value, context, {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
}

/** A signed delta, so a rise and a fall are distinguishable at a glance. */
export function formatDelta(
  value: number | null | undefined,
  precision: number,
  context: FormatContext,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return EM_DASH;
  }
  return formatNumber(value, context, {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
    signDisplay: 'exceptZero',
  });
}

type RelativeUnit = 'second' | 'minute' | 'hour' | 'day';

/** Pick the largest unit that still gives a number of at least one. */
export function chooseRelativeUnit(seconds: number): {
  unit: RelativeUnit;
  value: number;
} {
  const abs = Math.abs(seconds);
  if (abs < 60) return { unit: 'second', value: Math.round(seconds) };
  if (abs < 3600) return { unit: 'minute', value: Math.round(seconds / 60) };
  if (abs < 86400) return { unit: 'hour', value: Math.round(seconds / 3600) };
  return { unit: 'day', value: Math.round(seconds / 86400) };
}

/**
 * "2 minutes ago" / "২ মিনিট আগে" for an age in seconds.
 *
 * Ages are always in the past here, so the sign is negated for
 * Intl.RelativeTimeFormat, which expects a signed offset from now.
 */
export function formatAge(ageSeconds: number, context: FormatContext): string {
  const { unit, value } = chooseRelativeUnit(ageSeconds);
  return new Intl.RelativeTimeFormat(
    localeWithNumerals(context.tag),
    { numeric: 'auto', style: 'long' },
  ).format(-value, unit);
}

/**
 * A bare duration without "ago", for phrases like "5 minutes old".
 *
 * Built from NumberFormat's unit style rather than by stripping "ago" off a
 * RelativeTimeFormat result: in English the whole phrase " hours ago" arrives as
 * a single literal part, so removing it leaves a bare number and the sentence
 * reads "the newest reading is 10 old".
 */
export function formatDuration(
  seconds: number,
  context: FormatContext,
): string {
  const { unit, value } = chooseRelativeUnit(seconds);
  return new Intl.NumberFormat(
    localeWithNumerals(context.tag),
    { style: 'unit', unit, unitDisplay: 'long' },
  ).format(Math.abs(value));
}

export function formatDateTime(
  iso: string | null | undefined,
  context: FormatContext,
  options: Intl.DateTimeFormatOptions = {
    dateStyle: 'medium',
    timeStyle: 'short',
  },
): string {
  if (!iso) return EM_DASH;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return EM_DASH;

  return new Intl.DateTimeFormat(
    localeWithNumerals(context.tag),
    // Readings describe events at the field site, so they are always written in
    // the field's own time rather than the viewer's.
    { timeZone: 'Asia/Dhaka', ...options },
  ).format(date);
}
