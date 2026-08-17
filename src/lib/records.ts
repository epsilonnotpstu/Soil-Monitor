import type { ExportColumn } from './export-columns';

/**
 * Sorting and filtering for the records table.
 *
 * Kept out of the component so the ordering rules are testable. The one that
 * matters: a missing value never sorts as zero. Sorting a column with gaps must
 * not float those gaps into the middle of the range as though they were
 * measurements of nothing.
 */

export type SortDirection = 'asc' | 'desc';

export type SortState = {
  key: string;
  direction: SortDirection;
};

/**
 * Compare two cells, always sinking nulls to the end.
 *
 * Nulls go last in both directions rather than being treated as smallest. A
 * descending sort on moisture should show the wettest readings first, not a
 * block of rows where the sensor said nothing.
 */
export function compareCells(
  a: string | number | null,
  b: string | number | null,
  direction: SortDirection,
): number {
  // Nulls sink in both directions, so they are never compared as a magnitude.
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;

  const sign = direction === 'asc' ? 1 : -1;

  if (typeof a === 'number' && typeof b === 'number') {
    return (a - b) * sign;
  }

  return (
    String(a).localeCompare(String(b), undefined, { numeric: true }) * sign
  );
}

export function sortRows<T>(
  rows: readonly T[],
  columns: readonly ExportColumn<T>[],
  sort: SortState | null,
): T[] {
  if (!sort) return [...rows];

  const column = columns.find((c) => c.key === sort.key);
  if (!column) return [...rows];

  return [...rows].sort((a, b) =>
    compareCells(column.get(a), column.get(b), sort.direction),
  );
}

/**
 * Free-text filter across every column.
 *
 * Matches the raw cell values rather than the formatted display, so searching
 * "38.2" finds a reading whether or not the table is rounding it, and searching
 * a row number works too.
 */
export function filterRows<T>(
  rows: readonly T[],
  columns: readonly ExportColumn<T>[],
  search: string,
): T[] {
  const needle = search.trim().toLowerCase();
  if (needle === '') return [...rows];

  return rows.filter((row) =>
    columns.some((column) => {
      const value = column.get(row);
      if (value === null) return false;
      return String(value).toLowerCase().includes(needle);
    }),
  );
}

export function toggleSort(
  current: SortState | null,
  key: string,
): SortState | null {
  if (current?.key !== key) return { key, direction: 'asc' };
  if (current.direction === 'asc') return { key, direction: 'desc' };
  // Third click clears the sort and restores the natural order.
  return null;
}
