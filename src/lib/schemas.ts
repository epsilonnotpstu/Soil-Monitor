import { z } from 'zod';
import {
  toIsoOrNull,
  toNumberOrNull,
  toTrimmedStringOrNull,
} from './normalise';

/**
 * Zod schemas for every boundary.
 *
 * Types are inferred from these schemas rather than declared alongside them, so
 * a schema and its type cannot drift apart.
 *
 * The JSON keys below are derived from the Apps Script header transform
 * (lowercase, drop `(`, `)` and `%`, collapse non-alphanumerics to `_`, trim
 * leading and trailing `_`). They are reconciled against a real response before
 * anything depends on them — see docs/APPS_SCRIPT.md.
 */

// ---------------------------------------------------------------------------
// Cell primitives — normalisation happens here and nowhere else
// ---------------------------------------------------------------------------

const sheetNumber = z.preprocess(toNumberOrNull, z.number().nullable());
const sheetText = z.preprocess(toTrimmedStringOrNull, z.string().nullable());
const sheetTimestamp = z.preprocess(toIsoOrNull, z.string().nullable());
const sheetId = z.preprocess(
  (v) => toTrimmedStringOrNull(v) ?? '',
  z.string().min(1),
);

// ---------------------------------------------------------------------------
// Node readings — tab ESP_Data
// ---------------------------------------------------------------------------

export const espReadingSchema = z.object({
  /** Sheet row number, as a string. */
  id: sheetId,
  timestamp: sheetTimestamp,
  location: sheetText,
  moisture_raw_adc: sheetNumber,
  moisture: sheetNumber,
  tds_raw_adc: sheetNumber,
  tds_ppm: sheetNumber,
  rain_raw_adc: sheetNumber,
  rain_wetness: sheetNumber,
  rain_state: sheetText,
  soil_temp_c: sheetNumber,
  air_temp_c: sheetNumber,
  rh: sheetNumber,
  light_lux: sheetNumber,
});

export type EspReading = z.infer<typeof espReadingSchema>;

/**
 * A reading whose timestamp parsed. Time-series work needs a usable instant, and
 * a row without one cannot be placed on an axis or paired against a reference.
 */
export type TimedEspReading = EspReading & { timestamp: string };

export function hasTimestamp(reading: EspReading): reading is TimedEspReading {
  return reading.timestamp !== null;
}

// ---------------------------------------------------------------------------
// Reference readings — tab Reference_Readings
// ---------------------------------------------------------------------------

export const SAMPLE_TYPES = [
  'soil_insitu',
  'soil_extract_1_5',
  'irrigation_water',
  'pond_water',
  'groundwater',
] as const;

export const sampleTypeSchema = z.enum(SAMPLE_TYPES);
export type SampleType = z.infer<typeof sampleTypeSchema>;

export const referenceReadingSchema = z.object({
  id: sheetId,
  timestamp: sheetTimestamp,
  location: sheetText,
  sample_type: sheetText,
  depth_cm: sheetNumber,
  pms_714_moisture: sheetNumber,
  pcd_431_ec_us_cm: sheetNumber,
  pcd_431_tds_ppm: sheetNumber,
  pcd_431_temp_c: sheetNumber,
  salinity_meter_ppt: sheetNumber,
  salinity_meter_temp_c: sheetNumber,
  observer: sheetText,
  notes: sheetText,
});

export type ReferenceReading = z.infer<typeof referenceReadingSchema>;

/** Payload accepted by POST /api/reference. Written by a human, so validated hard. */
export const referenceInputSchema = z.object({
  location: z.string().min(1).max(64),
  sample_type: sampleTypeSchema,
  depth_cm: z.number().int().min(0).max(500).nullable(),
  pms_714_moisture: z.number().min(0).max(50).nullable(),
  pcd_431_ec_us_cm: z.number().min(0).max(20000).nullable(),
  pcd_431_tds_ppm: z.number().min(0).max(20000).nullable(),
  pcd_431_temp_c: z.number().min(0).max(60).nullable(),
  salinity_meter_ppt: z.number().min(0).max(100).nullable(),
  salinity_meter_temp_c: z.number().min(-10).max(80).nullable(),
  observer: z.string().max(120).nullable(),
  notes: z.string().max(1000).nullable(),
  /** Client-supplied instant, so a reading taken offline keeps its real time. */
  timestamp: z.iso.datetime().nullable(),
});

export type ReferenceInput = z.infer<typeof referenceInputSchema>;

// ---------------------------------------------------------------------------
// Locations
// ---------------------------------------------------------------------------

export const locationSchema = z.object({
  location: z.preprocess((v) => toTrimmedStringOrNull(v) ?? '', z.string()),
  count: z.preprocess((v) => toNumberOrNull(v) ?? 0, z.number()),
  firstSeen: sheetTimestamp,
  lastSeen: sheetTimestamp,
});

export type SensorLocation = z.infer<typeof locationSchema>;

// ---------------------------------------------------------------------------
// Calibration runs — tab Calibration_Runs
// ---------------------------------------------------------------------------

export const CALIBRATION_MODELS = ['linear', 'poly2'] as const;
export const CALIBRATION_METRICS = ['moisture', 'tds'] as const;

export const calibrationModelSchema = z.enum(CALIBRATION_MODELS);
export const calibrationMetricSchema = z.enum(CALIBRATION_METRICS);

export type CalibrationModel = z.infer<typeof calibrationModelSchema>;
export type CalibrationMetric = z.infer<typeof calibrationMetricSchema>;

/** Coefficients arrive as a JSON array string in the sheet cell. */
const jsonArray = z.preprocess((value) => {
  if (Array.isArray(value)) return value;
  const text = toTrimmedStringOrNull(value);
  if (text === null) return [];
  try {
    const parsed: unknown = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}, z.array(z.unknown()));

export const calibrationRunSchema = z.object({
  id: sheetId,
  created: sheetTimestamp,
  name: sheetText,
  metric: sheetText,
  model: sheetText,
  /** Highest order first, e.g. [a, b] for a·x + b. */
  coefficients: jsonArray.pipe(z.array(z.coerce.number())),
  n: sheetNumber,
  r2: sheetNumber,
  rmse: sheetNumber,
  range_covered: sheetNumber,
  point_ids: jsonArray.pipe(z.array(z.coerce.string())),
  notes: sheetText,
});

export type CalibrationRun = z.infer<typeof calibrationRunSchema>;

export const calibrationInputSchema = z.object({
  name: z.string().min(1).max(120),
  metric: calibrationMetricSchema,
  model: calibrationModelSchema,
  coefficients: z.array(z.number()).min(2).max(3),
  n: z.number().int().min(0),
  r2: z.number(),
  rmse: z.number().min(0),
  range_covered: z.number().min(0),
  point_ids: z.array(z.string()),
  notes: z.string().max(1000).nullable(),
});

export type CalibrationInput = z.infer<typeof calibrationInputSchema>;

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------

export const healthSchema = z.object({
  ok: z.preprocess((v) => v === true || v === 'true', z.boolean()),
  espRows: z.preprocess((v) => toNumberOrNull(v) ?? 0, z.number()),
  refRows: z.preprocess((v) => toNumberOrNull(v) ?? 0, z.number()),
  lastWrite: sheetTimestamp,
  serverTime: sheetTimestamp,
});

export type UpstreamHealth = z.infer<typeof healthSchema>;

/** What GET /api/health returns to our own client. */
export const healthResponseSchema = z.object({
  ok: z.boolean(),
  espRows: z.number(),
  refRows: z.number(),
  lastWrite: z.string().nullable(),
  serverTime: z.string().nullable(),
  lastWriteAgeSeconds: z.number().nullable(),
  checkedAt: z.string(),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

// ---------------------------------------------------------------------------
// Query parameters
// ---------------------------------------------------------------------------

const isoOptional = z.iso.datetime().optional();

export const readingsQuerySchema = z.object({
  from: isoOptional,
  to: isoOptional,
  location: z.string().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(20000).default(5000),
});

export type ReadingsQuery = z.infer<typeof readingsQuerySchema>;

export const pairsQuerySchema = z.object({
  location: z.string().min(1).max(64).optional(),
  from: isoOptional,
  to: isoOptional,
  /** Maximum node↔reference separation to consider a pair, in seconds. */
  toleranceSeconds: z.coerce.number().int().min(1).max(86400).default(600),
});

export type PairsQuery = z.infer<typeof pairsQuerySchema>;

// ---------------------------------------------------------------------------
// API envelopes
// ---------------------------------------------------------------------------

export const API_ERROR_CODES = [
  'BAD_REQUEST',
  'UNAUTHORISED',
  'UPSTREAM_TIMEOUT',
  'UPSTREAM_UNAVAILABLE',
  'UPSTREAM_MALFORMED',
  'UPSTREAM_ACTION_MISSING',
  'NOT_CONFIGURED',
  'INTERNAL',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.enum(API_ERROR_CODES),
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;

export function listResponseSchema<T extends z.ZodTypeAny>(row: T) {
  return z.object({
    count: z.number(),
    rows: z.array(row),
  });
}

export const espListResponseSchema = listResponseSchema(espReadingSchema);

/** What GET /api/readings returns to our own client. */
export const readingsResponseSchema = z.object({
  count: z.number(),
  rows: z.array(espReadingSchema),
});

export type ReadingsResponse = z.infer<typeof readingsResponseSchema>;

/** What GET /api/readings/latest returns: newest record per location. */
export const latestResponseSchema = z.object({
  rows: z.array(espReadingSchema),
  /** How far back the window reached, so the client can say what it means. */
  scannedRows: z.number(),
});

export type LatestResponse = z.infer<typeof latestResponseSchema>;

/** What GET /api/locations returns. */
export const locationsApiResponseSchema = z.object({
  locations: z.array(locationSchema),
});

export type LocationsResponse = z.infer<typeof locationsApiResponseSchema>;

/** What GET /api/reference returns. */
export const referenceListApiResponseSchema = z.object({
  count: z.number(),
  rows: z.array(referenceReadingSchema),
});

export type ReferenceListResponse = z.infer<
  typeof referenceListApiResponseSchema
>;

/** Acknowledgement for a write. */
export const okResponseSchema = z.object({ ok: z.boolean() });

export const PAIR_QUALITIES = ['close', 'loose', 'distant'] as const;
export const UNPAIRED_REASONS = [
  'no_location',
  'no_timestamp',
  'no_node_readings_at_location',
] as const;

export const pairSchema = z.object({
  reference: referenceReadingSchema,
  node: espReadingSchema,
  gapSeconds: z.number(),
  signedGapSeconds: z.number(),
  quality: z.enum(PAIR_QUALITIES),
});

/** What GET /api/analysis/pairs returns. */
export const pairsResponseSchema = z.object({
  pairs: z.array(pairSchema),
  unpaired: z.array(
    z.object({
      reference: referenceReadingSchema,
      reason: z.enum(UNPAIRED_REASONS),
    }),
  ),
  referenceCount: z.number(),
  nodeCount: z.number(),
});

export type PairsResponse = z.infer<typeof pairsResponseSchema>;
export const referenceListResponseSchema = listResponseSchema(
  referenceReadingSchema,
);
export const locationsResponseSchema = z.object({
  locations: z.array(locationSchema),
});
export const calibrationListResponseSchema =
  listResponseSchema(calibrationRunSchema);
