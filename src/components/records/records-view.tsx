'use client';

import { Columns3, Download, Search } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { LocationSwitcher } from '@/components/dashboard/location-switcher';
import { RangeSelector } from '@/components/dashboard/range-selector';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Drawer, DrawerContent } from '@/components/ui/drawer';
import { ErrorState } from '@/components/ui/error-state';
import { Input } from '@/components/ui/input';
import { Segmented, SegmentedItem } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ALL_LOCATIONS,
  resolveLocation,
  useDashboardParams,
} from '@/hooks/use-dashboard-params';
import { useFormat } from '@/hooks/use-format';
import { useLocations, useReadings } from '@/hooks/use-readings';
import { useReferenceReadings } from '@/hooks/use-reference';
import { API_BASE } from '@/lib/api-client';
import { isNative } from '@/lib/native';
import { saveAndShare } from '@/lib/native-download';
import {
  espColumns,
  referenceColumns,
  type DatasetKey,
  type ExportColumn,
} from '@/lib/export-columns';
import {
  filterRows,
  sortRows,
  toggleSort,
  type SortState,
} from '@/lib/records';
import type { EspReading, ReferenceReading } from '@/lib/schemas';
import { RecordTable } from './record-table';

type AnyRow = EspReading | ReferenceReading;

export function RecordsView() {
  const t = useTranslations('records');
  const format = useFormat();

  const { range, locationChoice, setParams } = useDashboardParams();
  const locations = useLocations();
  const location = resolveLocation(
    locationChoice,
    locations.data?.locations ?? [],
  );

  const [dataset, setDataset] = useState<DatasetKey>('esp');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<SortState | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(
    () =>
      new Set(
        [...espColumns, ...referenceColumns]
          .filter((c) => c.secondary)
          .map((c) => c.key),
      ),
  );
  const [selected, setSelected] = useState<AnyRow | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const espQuery = useReadings({ range, location, paused: true });
  const referenceQuery = useReferenceReadings(location);

  const query = dataset === 'esp' ? espQuery : referenceQuery;
  const allColumns = (
    dataset === 'esp' ? espColumns : referenceColumns
  ) as ExportColumn<AnyRow>[];

  const visibleColumns = useMemo(
    () => allColumns.filter((c) => !hidden.has(c.key)),
    [allColumns, hidden],
  );

  const rows = useMemo(() => {
    const source: AnyRow[] = query.data?.rows ?? [];
    // Search runs over every column, including hidden ones: a row number is
    // useful to look up whether or not that column is on screen.
    return sortRows(filterRows(source, allColumns, search), allColumns, sort);
  }, [query.data, allColumns, search, sort]);

  /**
   * The export URL carries the same filters the table is showing.
   *
   * The time window is passed by name and resolved server-side. Putting a
   * computed instant here would make the href differ between the server render
   * and hydration, which is a real mismatch and was one.
   *
   * Built against API_BASE so the Android build downloads from the deployed
   * origin rather than from its own bundle, like every other request.
   */
  const exportUrl = (format_: 'csv' | 'xlsx') => {
    const params = new URLSearchParams({
      dataset,
      format: format_,
      limit: '20000',
    });
    if (location) params.set('location', location);
    if (dataset === 'esp') params.set('range', range);
    return `${API_BASE}/api/export?${params.toString()}`;
  };

  if (query.isError) {
    return (
      <ErrorState error={query.error} onRetry={() => void query.refetch()} />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          type="single"
          value={dataset}
          onValueChange={(value) => {
            if (value === 'esp' || value === 'reference') {
              setDataset(value);
              setSort(null);
            }
          }}
          aria-label={t('datasetLabel')}
        >
          <SegmentedItem value="esp">{t('datasetNode')}</SegmentedItem>
          <SegmentedItem value="reference">
            {t('datasetReference')}
          </SegmentedItem>
        </Segmented>

        <LocationSwitcher
          locations={locations.data?.locations ?? []}
          value={location}
          onChange={(next) => setParams({ loc: next ?? ALL_LOCATIONS })}
          isLoading={locations.isPending}
        />

        {dataset === 'esp' && (
          <RangeSelector
            value={range}
            onChange={(next) => setParams({ range: next })}
          />
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="pl-9"
          />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">
              <Columns3 aria-hidden />
              {t('columns')}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto">
            <DropdownMenuLabel>{t('columns')}</DropdownMenuLabel>
            {allColumns.map((column) => (
              <DropdownMenuCheckboxItem
                key={column.key}
                checked={!hidden.has(column.key)}
                onSelect={(event) => {
                  // Keep the menu open so several columns can be toggled at once.
                  event.preventDefault();
                  setHidden((previous) => {
                    const next = new Set(previous);
                    if (next.has(column.key)) next.delete(column.key);
                    else next.add(column.key);
                    return next;
                  });
                }}
              >
                {column.header}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/*
          On the web a plain link is best: the browser streams the response,
          honours the Content-Disposition filename, and nothing is held in
          memory. Inside the Android WebView that same link silently does
          nothing — there is no download manager behind it — so the tap is
          intercepted and routed through Filesystem plus the share sheet.
        */}
        {(['csv', 'xlsx'] as const).map((kind) => (
          <Button key={kind} variant="outline" asChild>
            <a
              href={exportUrl(kind)}
              download
              onClick={(event) => {
                if (!isNative()) return;
                event.preventDefault();
                setDownloadError(null);
                void saveAndShare(
                  exportUrl(kind),
                  `mrittika-${dataset}.${kind}`,
                  t('exportTitle'),
                ).then((result) => {
                  if (result.status === 'failed') {
                    setDownloadError(t('exportFailed'));
                  }
                });
              }}
            >
              <Download aria-hidden />
              {kind.toUpperCase()}
            </a>
          </Button>
        ))}
      </div>

      {downloadError && (
        <p className="text-xs text-danger" role="alert">
          {downloadError}
        </p>
      )}

      <p className="text-xs text-text-muted">
        {t('rowCount', {
          shown: format.number(rows.length),
          total: format.number(query.data?.rows.length ?? 0),
        })}
        {' · '}
        {t('exportNote')}
      </p>

      <Card>
        <CardContent className="p-0">
          {query.isPending ? (
            <div className="flex flex-col gap-2 p-4">
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
            </div>
          ) : (
            <RecordTable
              rows={rows}
              columns={visibleColumns}
              sort={sort}
              onSortChange={(key) => setSort((s) => toggleSort(s, key))}
              onRowClick={setSelected}
            />
          )}
        </CardContent>
      </Card>

      <Drawer
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        {selected && (
          <DrawerContent title={t('detailTitle', { id: selected.id })}>
            <dl className="flex flex-col">
              {allColumns.map((column) => {
                const value = column.get(selected);
                return (
                  <div
                    key={column.key}
                    className="flex items-baseline justify-between gap-4 border-b border-border py-2 last:border-b-0"
                  >
                    <dt className="text-sm text-text-muted">{column.header}</dt>
                    <dd
                      className={
                        value === null
                          ? 'text-sm text-text-muted/60'
                          : 'numeric text-sm'
                      }
                    >
                      {value === null
                        ? t('missing')
                        : column.kind === 'timestamp' &&
                            typeof value === 'string'
                          ? format.dateTime(value)
                          : typeof value === 'number'
                            ? format.reading(value, column.precision)
                            : String(value)}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </DrawerContent>
        )}
      </Drawer>
    </div>
  );
}
