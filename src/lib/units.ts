/**
 * Unit conversions and salinity classification.
 *
 * Every constant in this file is a number that can end up in a thesis, so each
 * one is stated with its basis here and again in docs/ASSUMPTIONS.md. Nothing in
 * this module rounds, clamps or guesses: callers decide display precision.
 */

// ---------------------------------------------------------------------------
// Electrical conductivity
// ---------------------------------------------------------------------------

/**
 * 1 dS/m = 1 mS/cm = 1000 µS/cm.
 *
 * These are definitional SI relationships, not empirical factors. dS/m is the
 * unit every soil salinity threshold in the literature is quoted in; the PCD-431
 * reports µS/cm and mS/cm, so conversion happens on the way in.
 */
export const US_PER_DS = 1000;

export function microSiemensToDeciSiemens(uScm: number): number {
  return uScm / US_PER_DS;
}

export function deciSiemensToMicroSiemens(dSm: number): number {
  return dSm * US_PER_DS;
}

/** mS/cm and dS/m are the same magnitude; this exists for call-site clarity. */
export function milliSiemensToDeciSiemens(mScm: number): number {
  return mScm;
}

// ---------------------------------------------------------------------------
// Total dissolved solids
// ---------------------------------------------------------------------------

/**
 * TDS conversion scales.
 *
 * TDS is not measured directly by a conductivity meter — it is inferred from EC
 * by a scale factor that depends on which salt mixture the instrument assumes.
 * 0.5 is the NaCl scale, 0.7 the "442" scale (40% sulfate, 40% bicarbonate, 20%
 * chloride). Which one applies is a property of the meter's configuration, so it
 * is never assumed: it is carried explicitly.
 */
export const TDS_SCALES = {
  nacl: 0.5,
  '442': 0.7,
} as const;

export type TdsScale = keyof typeof TDS_SCALES;

/** TDS (ppm) = EC (µS/cm) × k. */
export function ecToTds(uScm: number, scale: TdsScale): number {
  return uScm * TDS_SCALES[scale];
}

/** EC (µS/cm) = TDS (ppm) / k. */
export function tdsToEc(ppm: number, scale: TdsScale): number {
  return ppm / TDS_SCALES[scale];
}

// ---------------------------------------------------------------------------
// Salinity mass fractions
// ---------------------------------------------------------------------------

/** 1 ppt = 1000 ppm. Definitional. */
export const PPM_PER_PPT = 1000;

export function pptToPpm(ppt: number): number {
  return ppt * PPM_PER_PPT;
}

export function ppmToPpt(ppm: number): number {
  return ppm / PPM_PER_PPT;
}

/** Salinity % × 10 = ppt. Definitional (1% = 10 parts per thousand). */
export function percentToPpt(percent: number): number {
  return percent * 10;
}

export function pptToPercent(ppt: number): number {
  return ppt / 10;
}

// ---------------------------------------------------------------------------
// Soil texture and the 1:5 extract problem
// ---------------------------------------------------------------------------

/**
 * Conversion factors from a 1:5 soil-to-water extract to a saturation extract
 * (ECe). A 1:5 extract is diluted, so it reads roughly 5-14x LOWER than ECe, and
 * the factor depends strongly on texture because texture governs how much water
 * a saturated paste holds.
 *
 * Ranges are the commonly cited bands; `factor` is the midpoint used as the
 * default. The midpoint is a convenience, not a measurement — the UI shows the
 * range alongside it so the choice stays visible.
 *
 * Applying ECe thresholds directly to a 1:5 reading understates salinity by
 * roughly an order of magnitude. That single mistake would misclassify every
 * plot in the study, which is why `classifySalinity` cannot be called without
 * stating the basis.
 */
export const SOIL_TEXTURES = {
  sandy: { min: 10, max: 14, factor: 12 },
  loam: { min: 7, max: 9, factor: 8 },
  clay: { min: 5, max: 6, factor: 5.5 },
} as const;

export type SoilTexture = keyof typeof SOIL_TEXTURES;

export const soilTextureKeys = Object.keys(SOIL_TEXTURES) as SoilTexture[];

/** Estimated ECe (dS/m) from a 1:5 extract reading (dS/m). */
export function extract15ToEce(
  ec15dSm: number,
  texture: SoilTexture,
  factorOverride?: number,
): number {
  const factor = factorOverride ?? SOIL_TEXTURES[texture].factor;
  return ec15dSm * factor;
}

// ---------------------------------------------------------------------------
// Salinity classification
// ---------------------------------------------------------------------------

/**
 * Salinity classes by EC of a *saturation extract* (ECe), in dS/m.
 *
 * Boundaries: <2 non-saline, 2-4 slightly, 4-8 moderately, 8-16 strongly,
 * >16 very strongly saline. These are the USDA/FAO bands and they are defined
 * for ECe only — never for a 1:5 extract, and never for irrigation or pond
 * water, which are classified on a different scale entirely.
 */
export const SALINITY_CLASS_BOUNDS = [2, 4, 8, 16] as const;

export type SalinityClass =
  | 'non_saline'
  | 'slightly_saline'
  | 'moderately_saline'
  | 'strongly_saline'
  | 'very_strongly_saline';

export const salinityClasses: readonly SalinityClass[] = [
  'non_saline',
  'slightly_saline',
  'moderately_saline',
  'strongly_saline',
  'very_strongly_saline',
];

function classFromEce(eceDSm: number): SalinityClass {
  if (eceDSm < 2) return 'non_saline';
  if (eceDSm < 4) return 'slightly_saline';
  if (eceDSm < 8) return 'moderately_saline';
  if (eceDSm < 16) return 'strongly_saline';
  return 'very_strongly_saline';
}

/**
 * What the EC value being classified actually represents.
 *
 * There is deliberately no default. A caller holding a 1:5 extract reading must
 * either supply a texture — accepting a stated, visible conversion — or accept a
 * relative-only result. The type makes the silent-misclassification path
 * unreachable rather than merely discouraged.
 */
export type SalinityBasis =
  | { sample: 'saturation_extract' }
  | {
      sample: 'extract_1_5';
      texture: SoilTexture | null;
      factorOverride?: number;
    }
  | { sample: 'water' };

export type SalinityAssessment =
  | {
      status: 'classified';
      /** ECe in dS/m, converted if the input was a 1:5 extract. */
      eceDSm: number;
      class: SalinityClass;
      /** Present when a texture conversion was applied. */
      conversion: {
        texture: SoilTexture;
        factor: number;
        measuredDSm: number;
      } | null;
    }
  | {
      status: 'relative_only';
      measuredDSm: number;
      reason: 'unknown_texture';
    }
  | {
      status: 'not_applicable';
      measuredDSm: number;
      reason: 'water_sample';
    };

/**
 * Classify a conductivity reading, given what it measures.
 *
 * @param ecDSm EC of the sample as measured, in dS/m.
 */
export function classifySalinity(
  ecDSm: number,
  basis: SalinityBasis,
): SalinityAssessment {
  if (basis.sample === 'water') {
    // Irrigation, pond and groundwater are judged against irrigation-suitability
    // scales, not the soil ECe bands. Returning a soil class here would be a
    // category error, so no class is returned at all.
    return {
      status: 'not_applicable',
      measuredDSm: ecDSm,
      reason: 'water_sample',
    };
  }

  if (basis.sample === 'saturation_extract') {
    return {
      status: 'classified',
      eceDSm: ecDSm,
      class: classFromEce(ecDSm),
      conversion: null,
    };
  }

  if (basis.texture === null) {
    return {
      status: 'relative_only',
      measuredDSm: ecDSm,
      reason: 'unknown_texture',
    };
  }

  const factor = basis.factorOverride ?? SOIL_TEXTURES[basis.texture].factor;
  const eceDSm = ecDSm * factor;

  return {
    status: 'classified',
    eceDSm,
    class: classFromEce(eceDSm),
    conversion: { texture: basis.texture, factor, measuredDSm: ecDSm },
  };
}
