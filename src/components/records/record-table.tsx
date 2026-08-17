'use client';

import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef } from 'react';
import { useFormat } from '@/hooks/use-format';
import type { ExportColumn } from '@/lib/export-columns';
import type { SortState } from '@/lib/records';
import { cn } from '@/lib/utils';

/**
 * Virtualised record table.
 *
 * A month of readings is roughly 86,000 rows; rendering them all would lock the
 * tab. Only the visible window is in the DOM, which is why the header is a
 * separate grid rather than a `<thead>` — a virtualised body cannot live inside
 * a normal table element and keep its scroll behaviour.
 */
const ROW_HEIGHT = 36;

export function RecordTable<T>({
  rows,
  columns,
  sort,
  onSortChange,
  onRowClick,
  height = 520,
}: {
  rows: readonly T[];
  columns: readonly ExportColumn<T>[];
  sort: SortState | null;
  onSortChange: (key: string) => void;
  onRowClick: (row: T) => void;
  height?: number;
}) {
  const t = useTranslations('records');
  const format = useFormat();
  const scrollRef = useRef<HTMLDivElement>(null);

  /*
   * React Compiler skips memoising this component because useVirtualizer
   * returns fresh functions each render. That is fine here: the table
   * re-renders on scroll by design, and nothing downstream memoises against
   * these values.
   */
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  });

  // A formatted timestamp needs roughly 170px; at 120 it was being clipped to
  // "g 2026, 21:56".
  const widthFor = (kind: string) =>
    kind === 'timestamp'
      ? 'minmax(180px, 200px)'
      : kind === 'text'
        ? 'minmax(120px, 1fr)'
        : '120px';

  const template = columns.map((c) => widthFor(c.kind)).join(' ');

  function renderCell(column: ExportColumn<T>, row: T): string {
    const value = column.get(row);
    if (value === null) return '—';
    if (column.kind === 'timestamp' && typeof value === 'string') {
      return format.dateTime(value);
    }
    if (typeof value === 'number') {
      return format.reading(value, column.precision);
    }
    return String(value);
  }

  if (rows.length === 0) {
    return (
      <div className="flex items-center justify-center p-8 text-sm text-text-muted">
        {t('empty')}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      {/*
        Explicit grid semantics. The rows carry role="row", which is only valid
        inside a grid, table or rowgroup — without the wrapper they were
        orphaned roles that assistive technology could not interpret.
      */}
      <div
        role="grid"
        aria-rowcount={rows.length}
        aria-colcount={columns.length}
        style={{ minWidth: `${columns.length * 130}px` }}
      >
        <div role="rowgroup">
          <div
            className="grid border-b border-border bg-surface text-xs text-text-muted"
            style={{ gridTemplateColumns: template }}
            role="row"
          >
            {columns.map((column) => {
              const active = sort?.key === column.key;
              return (
                <span
                  key={column.key}
                  role="columnheader"
                  aria-sort={
                    active
                      ? sort.direction === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="contents"
                >
                  <button
                    type="button"
                    onClick={() => onSortChange(column.key)}
                    className={cn(
                      'flex items-center gap-1 px-3 py-2 text-left transition-colors hover:text-text',
                      column.kind === 'number' && 'justify-end',
                      active && 'text-text',
                    )}
                  >
                    <span className="truncate">{column.header}</span>
                    {active &&
                      (sort.direction === 'asc' ? (
                        <ArrowUp className="size-3 shrink-0" aria-hidden />
                      ) : (
                        <ArrowDown className="size-3 shrink-0" aria-hidden />
                      ))}
                  </button>
                </span>
              );
            })}
          </div>
        </div>

        <div
          ref={scrollRef}
          role="rowgroup"
          style={{ height }}
          className="overflow-y-auto"
        >
          <div
            style={{
              height: `${virtualizer.getTotalSize()}px`,
              position: 'relative',
            }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const row = rows[virtualRow.index];
              if (!row) return null;

              return (
                <div
                  key={virtualRow.key}
                  className="absolute inset-x-0 grid cursor-pointer border-b border-border text-sm hover:bg-surface-sunk"
                  style={{
                    gridTemplateColumns: template,
                    height: `${virtualRow.size}px`,
                    transform: `translateY(${virtualRow.start}px)`,
                  }}
                  onClick={() => onRowClick(row)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onRowClick(row);
                    }
                  }}
                  /*
                   * role="row", not role="button": the cells inside carry
                   * role="gridcell", which is only valid within a row. A row is
                   * still focusable and still opens on Enter or Space, which is
                   * the ARIA grid pattern.
                   */
                  role="row"
                  aria-rowindex={virtualRow.index + 2}
                  tabIndex={0}
                >
                  {columns.map((column) => (
                    <span
                      role="gridcell"
                      key={column.key}
                      className={cn(
                        'flex items-center truncate px-3',
                        column.kind === 'number' && 'numeric justify-end',
                        column.kind === 'timestamp' && 'numeric text-xs',
                        column.kind === 'text' && 'text-text',
                        column.get(row) === null && 'text-text-muted',
                      )}
                    >
                      {renderCell(column, row)}
                    </span>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
