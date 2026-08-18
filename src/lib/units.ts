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

/**
 * What the user has told the app about the meter, which is not the same thing
 * as which scales exist.
 *
 * `unconfirmed` is the default and is a real state, not a missing value: nobody
 * has yet checked which factor the PCD-431 is set to, and until somebody does,
 * every TDS-derived figure is potentially 40% out. The app answers that by
 * declining to show those figures rather than by picking the more common scale
 * and hoping. `recoverTdsScale` in `tds-scale.ts` measures the answer from the
 * data, so this setting is a confirmation, not a guess.
 */
export const TDS_SCALE_SETTINGS = ['unconfirmed', 'nacl', '442'] as const;

export type TdsScaleSetting = (typeof TDS_SCALE_SETTINGS)[number];

export function isTdsScaleSetting(value: unknown): value is TdsScaleSetting {
  return (
    typeof value === 'string' &&
    (TDS_SCALE_SETTINGS as readonly string[]).includes(value)
  );
}

/**
 * The scale to compute with, or null while it is unconfirmed.
 *
 * Callers must handle the null. That is the point: the type makes "compute a
 * TDS figure without knowing the scale" unwriteable rather than merely
 * discouraged, in the same way `SalinityBasis` does for the 1:5 extract.
 */
export function resolvedTdsScale(setting: TdsScaleSetting): TdsScale | null {
  return setting === 'unconfirmed' ? null : setting;
}

/** TDS (ppm) = EC (µS/cm) × k. */
export function ecToTds(uScm: number, scale: TdsScale): number {
  return uScm * TDS_SCALES[scale];
}

/** EC (µS/cm) = TDS (ppm) / k. */
export function tdsToEc(ppm: number, scale: TdsScale): number {
  return ppm / TDS_SCALES[scale];
}

/**
 * Salinity in ppt implied by a conductivity reading, at a stated scale.
 *
 * TDS in ppm and salinity in ppt are the same quantity in different units, so
 * this is `ecToTds` divided by a thousand. It exists as its own function
 * because it is what the pen-type meter reports, and comparing the two
 * instruments needs both sides in the same unit.
 *
 * The scale is still carried explicitly. A ppt figure derived at the wrong k is
 * wrong by 40%, exactly like the TDS figure it comes from.
 */
export function ecToPpt(uScm: number, scale: TdsScale): number {
  return ecToTds(uScm, scale) / PPM_PER_PPT;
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

// ---------------------------------------------------------------------------
// Osmotic potential
// ---------------------------------------------------------------------------

/**
 * Osmotic pressure per unit of conductivity, in atmospheres per dS/m.
 *
 * USDA Agriculture Handbook 60 (Richards, 1954): osmotic pressure in
 * atmospheres is approximately 0.36 × EC in mmhos/cm, and mmhos/cm is dS/m
 * under its old name. The relationship is an empirical fit across the salt
 * mixtures found in saturation extracts, not a physical identity.
 */
export const OSMOTIC_ATM_PER_DS = 0.36;

/** 1 standard atmosphere in MPa. Definitional. */
export const ATM_IN_MPA = 0.101325;

/**
 * Osmotic potential of a saturation extract, in MPa. Always negative or zero —
 * dissolved salt lowers the water potential, which is the mechanism by which
 * salinity limits a plant's ability to take up water even from wet soil.
 *
 * Takes **ECe**, not a raw 1:5 reading. It is deliberately not exported as
 * something that can be handed an arbitrary conductivity: the caller has to
 * have converted to a saturation extract first, which in this app means
 * `classifySalinity` returned a real class and therefore a stated texture. That
 * keeps the 1:5 guardrail in front of this number too, instead of offering a
 * second doorway around it.
 */
export function osmoticPotentialMPa(eceDSm: number): number {
  return -OSMOTIC_ATM_PER_DS * ATM_IN_MPA * eceDSm;
}

// ---------------------------------------------------------------------------
// Water quality — a different question from soil salinity
// ---------------------------------------------------------------------------

/**
 * Irrigation, pond and groundwater are judged on their own published scales,
 * never on the soil ECe bands. `classifySalinity` correctly refuses them; these
 * are the bands that do apply, so a water sample yields something rather than
 * nothing.
 *
 * Two independent published schemes are reported side by side because they
 * answer different questions and neither subsumes the other:
 *
 * - **FAO-29** (Ayers & Westcot, 1985, Table 1) — degree of restriction on use
 *   from salinity, by ECw in dS/m.
 * - **USSL** (Richards, 1954, Handbook 60) — the C1–C4 salinity-hazard classes
 *   by EC in µS/cm at 25 °C, which is the classification most Bangladeshi
 *   groundwater surveys are reported in.
 *
 * Both describe salinity hazard only. Neither says anything about **sodicity**,
 * which needs individual cation concentrations (the S1–S4 half of the USSL
 * diagram, and SAR generally). No instrument in this study measures those, so
 * no sodium hazard is reported — not as a low value, but not at all.
 */
export const FAO29_ECW_BOUNDS = [0.7, 3.0] as const;

export type WaterRestriction = 'none' | 'slight_to_moderate' | 'severe';

export const USSL_EC_BOUNDS = [250, 750, 2250] as const;

export type WaterSalinityHazard = 'c1' | 'c2' | 'c3' | 'c4';

export type WaterQualityAssessment = {
  ecUsCm: number;
  ecDSm: number;
  /** FAO-29 degree of restriction on use, from salinity alone. */
  restriction: WaterRestriction;
  /** USSL salinity-hazard class C1–C4. */
  hazard: WaterSalinityHazard;
};

export function classifyIrrigationWater(
  ecUsCm: number,
): WaterQualityAssessment {
  const ecDSm = microSiemensToDeciSiemens(ecUsCm);
  const [faoLow, faoHigh] = FAO29_ECW_BOUNDS;
  const [c1, c2, c3] = USSL_EC_BOUNDS;

  const restriction: WaterRestriction =
    ecDSm < faoLow ? 'none' : ecDSm <= faoHigh ? 'slight_to_moderate' : 'severe';

  const hazard: WaterSalinityHazard =
    ecUsCm < c1 ? 'c1' : ecUsCm < c2 ? 'c2' : ecUsCm < c3 ? 'c3' : 'c4';

  return { ecUsCm, ecDSm, restriction, hazard };
}
