import { describe, expect, it } from 'vitest';
import type { ExportColumn } from './export-columns';
import { compareCells, filterRows, sortRows, toggleSort } from './records';

type Row = { id: string; moisture: number | null; location: string | null };

const columns: ExportColumn<Row>[] = [
  {
    key: 'id',
    header: 'Row',
    unit: null,
    kind: 'text',
    precision: 0,
    get: (r) => r.id,
  },
  {
    key: 'moisture',
    header: 'moisture (%)',
    unit: '%',
    kind: 'number',
    precision: 1,
    get: (r) => r.moisture,
  },
  {
    key: 'location',
    header: 'Location',
    unit: null,
    kind: 'text',
    precision: 0,
    get: (r) => r.location,
  },
];

const rows: Row[] = [
  { id: '1', moisture: 38.2, location: 'P-01' },
  { id: '2', moisture: null, location: 'P-01' },
  { id: '3', moisture: 41.7, location: 'P-02' },
  { id: '4', moisture: 0, location: 'TEST' },
];

describe('compareCells', () => {
  it('sinks nulls to the end ascending', () => {
    expect(compareCells(null, 5, 'asc')).toBeGreaterThan(0);
    expect(compareCells(5, null, 'asc')).toBeLessThan(0);
  });

  it('sinks nulls to the end descending too', () => {
    // A descending sort should show the wettest readings first, not a block of
    // rows where the sensor said nothing.
    expect(compareCells(null, 5, 'desc')).toBeGreaterThan(0);
    expect(compareCells(5, null, 'desc')).toBeLessThan(0);
  });

  it('treats two nulls as equal', () => {
    expect(compareCells(null, null, 'asc')).toBe(0);
  });

  it('orders numbers numerically, not as text', () => {
    expect(compareCells(9, 10, 'asc')).toBeLessThan(0);
  });

  it('orders text naturally, so P-2 comes before P-10', () => {
    expect(compareCells('P-2', 'P-10', 'asc')).toBeLessThan(0);
  });
});

describe('sortRows', () => {
  it('puts the missing reading last, not in the middle', () => {
    const sorted = sortRows(rows, columns, {
      key: 'moisture',
      direction: 'asc',
    });
    expect(sorted.map((r) => r.id)).toEqual(['4', '1', '3', '2']);
  });

  it('keeps a real zero in its numeric place', () => {
    // 0 is a measurement and sorts as the smallest value, unlike null.
    const sorted = sortRows(rows, columns, {
      key: 'moisture',
      direction: 'asc',
    });
    expect(sorted[0]?.moisture).toBe(0);
  });

  it('reverses on descending but still sinks the null', () => {
    const sorted = sortRows(rows, columns, {
      key: 'moisture',
      direction: 'desc',
    });
    expect(sorted.map((r) => r.id)).toEqual(['3', '1', '4', '2']);
  });

  it('leaves the order untouched with no sort', () => {
    expect(sortRows(rows, columns, null).map((r) => r.id)).toEqual([
      '1',
      '2',
      '3',
      '4',
    ]);
  });

  it('does not mutate the input', () => {
    const input = [...rows];
    sortRows(input, columns, { key: 'moisture', direction: 'desc' });
    expect(input.map((r) => r.id)).toEqual(['1', '2', '3', '4']);
  });

  it('ignores an unknown column rather than throwing', () => {
    expect(
      sortRows(rows, columns, { key: 'nope', direction: 'asc' }),
    ).toHaveLength(4);
  });
});

describe('filterRows', () => {
  it('matches across every column', () => {
    expect(filterRows(rows, columns, 'P-02').map((r) => r.id)).toEqual(['3']);
  });

  it('matches raw values, not the rounded display', () => {
    expect(filterRows(rows, columns, '38.2').map((r) => r.id)).toEqual(['1']);
  });

  it('is case insensitive', () => {
    expect(filterRows(rows, columns, 'test')).toHaveLength(1);
  });

  it('never matches a missing value', () => {
    // Searching "null" must not surface rows where the sensor said nothing.
    expect(filterRows(rows, columns, 'null')).toHaveLength(0);
  });

  it('returns everything for an empty search', () => {
    expect(filterRows(rows, columns, '   ')).toHaveLength(4);
  });
});

describe('toggleSort', () => {
  it('cycles ascending, descending, then off', () => {
    const first = toggleSort(null, 'moisture');
    expect(first).toEqual({ key: 'moisture', direction: 'asc' });

    const second = toggleSort(first, 'moisture');
    expect(second).toEqual({ key: 'moisture', direction: 'desc' });

    expect(toggleSort(second, 'moisture')).toBeNull();
  });

  it('starts ascending when switching column', () => {
    expect(
      toggleSort({ key: 'moisture', direction: 'desc' }, 'location'),
    ).toEqual({ key: 'location', direction: 'asc' });
  });
});
