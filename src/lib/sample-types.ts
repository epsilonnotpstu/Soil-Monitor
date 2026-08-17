import type { SampleType } from './schemas';
import type { SalinityBasis, SoilTexture } from './units';

/**
 * What each sample type means for the instruments and for classification.
 *
 * This is domain knowledge, not UI preference. The PCD-431 is a liquid-only
 * probe: asking for an EC reading on an in-situ soil measurement would invite
 * someone to write down a number the instrument cannot produce. Equally, the
 * PMS-714 is a two-pin probe pushed into soil — it has nothing to say about a
 * jar of pond water.
 *
 * Showing every field for every sample type would make both mistakes easy, so
 * relevance is declared here and the form follows it.
 */

export type SampleTypeDefinition = {
  key: SampleType;
  /** Translation key under the `sampleType` namespace. */
  i18nKey: string;
  /** Instruments that produce a meaningful reading for this sample. */
  fields: {
    depth: boolean;
    /** Lutron PMS-714 two-pin soil moisture probe. */
    pms714: boolean;
    /** Lutron PCD-431 conductivity probe — liquid only. */
    pcd431: boolean;
    /** Pen-type salinity meter — liquid only. */
    salinityPen: boolean;
  };
  /** Whether this sample is soil or water, for salinity classification. */
  medium: 'soil' | 'water';
};

export const sampleTypes: readonly SampleTypeDefinition[] = [
  {
    key: 'soil_insitu',
    i18nKey: 'soil_insitu',
    // The conductivity probe reads nothing in soil; only the moisture pins apply.
    fields: { depth: true, pms714: true, pcd431: false, salinityPen: false },
    medium: 'soil',
  },
  {
    key: 'soil_extract_1_5',
    i18nKey: 'soil_extract_1_5',
    // A 1:5 extract is a liquid, so the conductivity instruments apply and the
    // soil moisture probe does not.
    fields: { depth: true, pms714: false, pcd431: true, salinityPen: true },
    medium: 'soil',
  },
  {
    key: 'irrigation_water',
    i18nKey: 'irrigation_water',
    fields: { depth: false, pms714: false, pcd431: true, salinityPen: true },
    medium: 'water',
  },
  {
    key: 'pond_water',
    i18nKey: 'pond_water',
    fields: { depth: true, pms714: false, pcd431: true, salinityPen: true },
    medium: 'water',
  },
  {
    key: 'groundwater',
    i18nKey: 'groundwater',
    fields: { depth: true, pms714: false, pcd431: true, salinityPen: true },
    medium: 'water',
  },
];

const bySampleType = new Map<SampleType, SampleTypeDefinition>(
  sampleTypes.map((s) => [s.key, s]),
);

export function getSampleType(key: SampleType): SampleTypeDefinition {
  const definition = bySampleType.get(key);
  if (!definition) throw new Error(`Unknown sample type: ${key}`);
  return definition;
}

/**
 * Build the salinity classification basis for a sample.
 *
 * A 1:5 extract carries its texture through so `classifySalinity` can convert to
 * ECe. Passing `null` for texture yields a relative-only result rather than a
 * class — which is the intended behaviour when texture is unknown, not a
 * degraded fallback.
 */
export function salinityBasisFor(
  sampleType: SampleType,
  texture: SoilTexture | null,
): SalinityBasis {
  if (sampleType === 'soil_extract_1_5') {
    return { sample: 'extract_1_5', texture };
  }
  if (getSampleType(sampleType).medium === 'water') {
    return { sample: 'water' };
  }
  // An in-situ soil reading is not an extract at all; the ECe bands do not
  // apply to it either, so it is treated as a water-style "no class" case.
  return { sample: 'water' };
}
