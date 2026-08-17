import type {
  CalibrationInput,
  CalibrationRun,
  EspReading,
  ReadingsQuery,
  ReferenceInput,
  ReferenceReading,
  SensorLocation,
  UpstreamHealth,
} from '../schemas';

/**
 * The data source contract.
 *
 * API routes depend on this interface, never on Google Sheets directly. Moving
 * the node onto an MQTT broker, a Postgres table or a direct ESP endpoint later
 * means writing one new implementation and changing one line in `getProvider` —
 * no route, hook or view needs to know.
 */
export interface DataProvider {
  readonly id: string;

  listEspReadings(query: ReadingsQuery): Promise<EspReading[]>;
  listReferenceReadings(query: ReadingsQuery): Promise<ReferenceReading[]>;
  appendReferenceReading(input: ReferenceInput): Promise<void>;

  listLocations(): Promise<SensorLocation[]>;

  listCalibrationRuns(): Promise<CalibrationRun[]>;
  appendCalibrationRun(input: CalibrationInput): Promise<void>;

  health(): Promise<UpstreamHealth>;
}
