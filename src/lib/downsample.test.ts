import { describe, expect, it } from 'vitest';
import { decimateRows } from './downsample';
import type { ChartRow } from './series';

function ramp(count: number, start = 0): ChartRow[] {
  return Array.from({ length: count }, (_, i) => ({
    t: (start + i) * 30_000,
    moisture: 30 + Math.sin(i / 7) * 5,
  }));
}

describe('decimateRows', () => {
  it('leaves a small series untouched', () => {
    const rows = ramp(100);
    const result = decimateRows(rows, 'moisture', 1200);
    expect(result.decimated).toBe(false);
    expect(result.rows).toHaveLength(100);
    expect(result.shown).toBe(100);
    expect(result.total).toBe(100);
  });

  it('reduces a large series to roughly the budget', () => {
    const rows = ramp(50_000);
    const result = decimateRows(rows, 'moisture', 1200);
    expect(result.decimated).toBe(true);
    expect(result.total).toBe(50_000);
    expect(result.shown).toBeLessThanOrEqual(1300);
    expect(result.shown).toBeGreaterThan(500);
  });

  it('keeps the first and last reading', () => {
    const rows = ramp(20_000);
    const result = decimateRows(rows, 'moisture', 800);
    expect(result.rows[0]?.t).toBe(rows[0]?.t);
    expect(result.rows[result.rows.length - 1]?.t).toBe(
      rows[rows.length - 1]?.t,
    );
  });

  it('preserves a spike instead of averaging it away', () => {
    // A moisture spike during a wet period is the most useful feature on the
    // chart. Uniform sampling would drop it; LTTB keeps it.
    const rows = ramp(10_000);
    const spikeIndex = 5000;
    const spiked = rows.map((row, i) =>
      i === spikeIndex ? { ...row, moisture: 95 } : row,
    );

    const result = decimateRows(spiked, 'moisture', 500);
    const maximum = Math.max(
      ...result.rows.map((r) =>
        typeof r.moisture === 'number' ? r.moisture : 0,
      ),
    );
    expect(maximum).toBe(95);
  });

  it('never drops a gap marker', () => {
    // Dropping a break would silently join two runs across a hole in the record.
    const before = ramp(5000);
    const after = ramp(5000, 20_000);
    const rows: ChartRow[] = [
      ...before,
      { t: 600_000, moisture: null, gap: true },
      ...after,
    ];

    const result = decimateRows(rows, 'moisture', 400);
    const breaks = result.rows.filter((r) => r.gap);
    expect(breaks).toHaveLength(1);
    expect(breaks[0]?.t).toBe(600_000);
  });

  it('counts readings, not the synthetic gap markers', () => {
    // "Showing N of M readings" would overstate the data held if a break row
    // counted as a measurement.
    const rows: ChartRow[] = [
      { t: 0, moisture: 30 },
      { t: 600_000, moisture: null, gap: true },
      { t: 1_200_000, moisture: 31 },
    ];
    const result = decimateRows(rows, 'moisture', 1200);
    expect(result.total).toBe(2);
    expect(result.shown).toBe(2);
  });

  it('keeps rows whole so every series stays on the same x values', () => {
    const rows: ChartRow[] = Array.from({ length: 5000 }, (_, i) => ({
      t: i * 30_000,
      moisture: 30 + (i % 11),
      rh: 70 + (i % 5),
    }));

    const result = decimateRows(rows, 'moisture', 300);
    // Every retained row still carries both series; decimating each series
    // independently would put lines on different x positions and make a
    // crosshair reading meaningless.
    expect(result.rows.every((r) => 'moisture' in r && 'rh' in r)).toBe(true);
  });

  it('returns the input when there is no driving series', () => {
    const rows = ramp(5000);
    const result = decimateRows(rows, null, 200);
    expect(result.decimated).toBe(false);
    expect(result.rows).toHaveLength(5000);
  });

  it('stays in time order', () => {
    const result = decimateRows(ramp(9000), 'moisture', 400);
    for (let i = 1; i < result.rows.length; i += 1) {
      expect(result.rows[i]!.t).toBeGreaterThan(result.rows[i - 1]!.t);
    }
  });
});
