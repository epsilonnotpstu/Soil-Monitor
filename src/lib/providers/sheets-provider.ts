import 'server-only';
import type { z } from 'zod';
import {
  calibrationRunSchema,
  espReadingSchema,
  healthSchema,
  locationSchema,
  referenceReadingSchema,
  type CalibrationInput,
  type CalibrationRun,
  type EspReading,
  type ReadingsQuery,
  type ReferenceInput,
  type ReferenceReading,
  type SensorLocation,
  type UpstreamHealth,
} from '../schemas';
import { callAppsScript, UpstreamError } from '../sheets';
import type { DataProvider } from './types';

/**
 * Google Sheets implementation of the data contract, via the deployed Apps
 * Script. Rows arrive as loose sheet values and leave normalised: every numeric
 * field is `number | null`, every timestamp is ISO 8601 UTC.
 */

/**
 * Parse each row independently so one malformed row cannot discard a whole
 * range. Rows that fail validation are dropped rather than repaired — inventing
 * a value to satisfy a schema is exactly the failure this app exists to avoid —
 * and the count of dropped rows is surfaced so it can be investigated.
 */
function parseRows<S extends z.ZodTypeAny>(
  schema: S,
  rows: unknown,
): { parsed: z.infer<S>[]; dropped: number } {
  if (!Array.isArray(rows)) {
    throw new UpstreamError(
      'UPSTREAM_MALFORMED',
      'Apps Script response did not contain a rows array.',
    );
  }

  const parsed: z.infer<S>[] = [];
  let dropped = 0;

  for (const row of rows) {
    const result = schema.safeParse(row);
    if (result.success) {
      parsed.push(result.data);
    } else {
      dropped += 1;
    }
  }

  return { parsed, dropped };
}

function readRows(body: unknown): unknown {
  if (typeof body === 'object' && body !== null && 'rows' in body) {
    return (body as { rows: unknown }).rows;
  }
  return body;
}

export class SheetsProvider implements DataProvider {
  readonly id = 'google-sheets';

  async listEspReadings(query: ReadingsQuery): Promise<EspReading[]> {
    const body = await callAppsScript('list', {
      tab: 'esp',
      limit: query.limit,
      from: query.from,
      to: query.to,
      location: query.location,
    });
    return parseRows(espReadingSchema, readRows(body)).parsed;
  }

  async listReferenceReadings(
    query: ReadingsQuery,
  ): Promise<ReferenceReading[]> {
    const body = await callAppsScript('list', {
      tab: 'reference',
      limit: query.limit,
      from: query.from,
      to: query.to,
      location: query.location,
    });
    return parseRows(referenceReadingSchema, readRows(body)).parsed;
  }

  async appendReferenceReading(input: ReferenceInput): Promise<void> {
    // Parameter names are the deployed script's, not ours — see appendReference
    // in apps-script/Code.gs. `pms714` and `ectemp` in particular do not follow
    // the column names, and getting them wrong writes blanks into the sheet
    // without any error, because numOrBlank turns an undefined into ''.
    await callAppsScript('appendref', {
      loc: input.location,
      sampletype: input.sample_type,
      depth: input.depth_cm ?? undefined,
      pms714: input.pms_714_moisture ?? undefined,
      ec: input.pcd_431_ec_us_cm ?? undefined,
      tds: input.pcd_431_tds_ppm ?? undefined,
      ectemp: input.pcd_431_temp_c ?? undefined,
      salinity: input.salinity_meter_ppt ?? undefined,
      saltemp: input.salinity_meter_temp_c ?? undefined,
      observer: input.observer ?? undefined,
      notes: input.notes ?? undefined,
      timestamp: input.timestamp ?? undefined,
    });
  }

  async listLocations(): Promise<SensorLocation[]> {
    const body = await callAppsScript('locations');
    const raw =
      typeof body === 'object' && body !== null && 'locations' in body
        ? (body as { locations: unknown }).locations
        : body;
    return parseRows(locationSchema, raw).parsed;
  }

  async listCalibrationRuns(): Promise<CalibrationRun[]> {
    const body = await callAppsScript('calibration', { sub: 'list' });
    return parseRows(calibrationRunSchema, readRows(body)).parsed;
  }

  async appendCalibrationRun(input: CalibrationInput): Promise<void> {
    await callAppsScript('calibration', {
      sub: 'append',
      name: input.name,
      metric: input.metric,
      model: input.model,
      coefficients: JSON.stringify(input.coefficients),
      n: input.n,
      r2: input.r2,
      rmse: input.rmse,
      range: input.range_covered,
      pointids: JSON.stringify(input.point_ids),
      notes: input.notes ?? undefined,
    });
  }

  async health(): Promise<UpstreamHealth> {
    const body = await callAppsScript('health');
    const result = healthSchema.safeParse(body);
    if (!result.success) {
      throw new UpstreamError(
        'UPSTREAM_MALFORMED',
        'Health response did not match the expected shape.',
        result.error.issues,
      );
    }
    return result.data;
  }
}
