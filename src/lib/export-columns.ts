import { derivedMetrics } from './derived';
import { metrics } from './metrics';
import type { EspReading, ReferenceReading } from './schemas';

/**
 * Column definitions shared by the records table, the CSV and the XLSX.
 *
 * Headers are always English, never the UI language. A file whose column names
 * change with the viewer's locale cannot be reimported, cannot be diffed against
 * an earlier export, and cannot be handed to a supervisor who reads the other
 * language. The interface translates; the artefact does not.
 */

export type ColumnKind = 'text' | 'number' | 'timestamp';

export type ExportColumn<T> = {
  key: string;
  /** English header, written verbatim into the file. */
  header: string;
  /** Unit as displayed, or null where the column carries no unit. */
  unit: string | null;
  kind: ColumnKind;
  /** Decimal places for display in the table. Files keep full precision. */
  precision: number;
  get: (row: T) => string | number | null;
  /** Hidden by default in the table, still always exported. */
  secondary?: boolean;
};

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' ? value : null;
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/**
 * Node columns.
 *
 * Built from the metric registry so a new sensor appears in the table and in
 * every export without anyone remembering to add it here. Raw ADC columns are
 * marked secondary: they matter for calibration and clutter the table
 * otherwise, but they are never dropped from a file.
 */
export const espColumns: ExportColumn<EspReading>[] = [
  {
    key: 'id',
    header: 'Row',
    unit: null,
    kind: 'text',
    precision: 0,
    get: (r) => r.id,
    secondary: true,
  },
  {
    key: 'timestamp',
    header: 'Timestamp (UTC)',
    unit: null,
    kind: 'timestamp',
    precision: 0,
    get: (r) => r.timestamp,
  },
  {
    key: 'location',
    header: 'Location',
    unit: null,
    kind: 'text',
    precision: 0,
    get: (r) => r.location,
  },
  ...metrics.flatMap((metric): ExportColumn<EspReading>[] => {
    const value: ExportColumn<EspReading> = {
      key: metric.key,
      header: `${metric.key} (${metric.unit})`,
      unit: metric.unit,
      kind: 'number',
      precision: metric.precision,
      get: (r) => numberOrNull(r[metric.sheetKey]),
    };

    if (metric.rawAdcKey === null) return [value];

    const rawKey = metric.rawAdcKey;
    return [
      value,
      {
        key: rawKey,
        header: `${rawKey}`,
        unit: 'ADC',
        kind: 'number',
        precision: 0,
        get: (r) => numberOrNull(r[rawKey]),
        secondary: true,
      },
    ];
  }),
  {
    key: 'rain_state',
    header: 'Rain state',
    unit: null,
    kind: 'text',
    precision: 0,
    get: (r) => r.rain_state,
  },
  /*
   * Derived columns, built from the derived registry for the same reason the
   * measured ones are built from the metric registry.
   *
   * They are marked secondary so the records table stays about what the node
   * reported, while the file still carries them — an export is what gets read
   * six months later, and recomputing a dew point by hand from a CSV is exactly
   * the sort of step where a transcription error enters a thesis.
   *
   * The header says "derived" on every one of them. Nobody opening the file
   * should have to guess which columns were measured.
   */
  ...derivedMetrics.map(
    (derived): ExportColumn<EspReading> => ({
      key: derived.key,
      header: `${derived.key} (${derived.unit}, derived)`,
      unit: derived.unit,
      kind: 'number',
      precision: derived.precision,
      get: (r) => derived.compute(r),
      secondary: true,
    }),
  ),
];

/** Reference columns, in the order the sheet holds them. */
export const referenceColumns: ExportColumn<ReferenceReading>[] = [
  {
    key: 'id',
    header: 'Row',
    unit: null,
    kind: 'text',
    precision: 0,
    get: (r) => r.id,
    secondary: true,
  },
  {
    key: 'timestamp',
    header: 'Timestamp (UTC)',
    unit: null,
    kind: 'timestamp',
    precision: 0,
    get: (r) => r.timestamp,
  },
  {
    key: 'location',
    header: 'Location',
    unit: null,
    kind: 'text',
    precision: 0,
    get: (r) => r.location,
  },
  {
    key: 'sample_type',
    header: 'Sample type',
    unit: null,
    kind: 'text',
    precision: 0,
    get: (r) => textOrNull(r.sample_type),
  },
  {
    key: 'depth_cm',
    header: 'Depth (cm)',
    unit: 'cm',
    kind: 'number',
    precision: 0,
    get: (r) => r.depth_cm,
  },
  {
    key: 'pms_714_moisture',
    header: 'PMS-714 moisture (%)',
    unit: '%',
    kind: 'number',
    precision: 1,
    get: (r) => r.pms_714_moisture,
  },
  {
    key: 'pcd_431_ec_us_cm',
    header: 'PCD-431 EC (uS/cm)',
    unit: 'µS/cm',
    kind: 'number',
    precision: 0,
    get: (r) => r.pcd_431_ec_us_cm,
  },
  {
    key: 'pcd_431_tds_ppm',
    header: 'PCD-431 TDS (ppm)',
    unit: 'ppm',
    kind: 'number',
    precision: 0,
    get: (r) => r.pcd_431_tds_ppm,
  },
  {
    key: 'pcd_431_temp_c',
    header: 'PCD-431 temp (C)',
    unit: '°C',
    kind: 'number',
    precision: 1,
    get: (r) => r.pcd_431_temp_c,
  },
  {
    key: 'salinity_meter_ppt',
    header: 'Salinity meter (ppt)',
    unit: 'ppt',
    kind: 'number',
    precision: 2,
    get: (r) => r.salinity_meter_ppt,
  },
  {
    key: 'salinity_meter_temp_c',
    header: 'Salinity meter temp (C)',
    unit: '°C',
    kind: 'number',
    precision: 1,
    get: (r) => r.salinity_meter_temp_c,
    secondary: true,
  },
  {
    key: 'observer',
    header: 'Observer',
    unit: null,
    kind: 'text',
    precision: 0,
    get: (r) => r.observer,
  },
  {
    key: 'notes',
    header: 'Notes',
    unit: null,
    kind: 'text',
    precision: 0,
    get: (r) => r.notes,
  },
];

export type DatasetKey = 'esp' | 'reference';

export function columnsFor(
  dataset: DatasetKey,
): ExportColumn<EspReading>[] | ExportColumn<ReferenceReading>[] {
  return dataset === 'esp' ? espColumns : referenceColumns;
}
