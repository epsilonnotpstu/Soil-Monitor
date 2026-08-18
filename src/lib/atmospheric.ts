/**
 * Atmospheric quantities derived from the node's own air temperature and
 * relative humidity.
 *
 * Nothing here is measured. Every value is computed from two columns the node
 * already writes, using published formulae with published coefficients, so each
 * function states which formula it is and what its validity window is. Outside
 * that window the answer is `null` rather than an extrapolation, because an
 * extrapolated dew point looks exactly like a measured one on screen.
 *
 * A caveat that belongs in the UI, not only here: **no accuracy figure exists
 * anywhere in this project for the node's air/RH sensor.** The formulae below
 * are accurate to a few hundredths of a degree, but that says nothing about the
 * inputs. No uncertainty band is claimed for any of these quantities, following
 * the same rule as `instruments.ts` — a missing band beats an invented one.
 *
 * Every function takes `number | null` and returns `number | null`. One missing
 * input yields a missing result. Nothing substitutes a default, and nothing
 * returns 0 for "unknown": a dew point of 0 °C is a real winter morning.
 */

// ---------------------------------------------------------------------------
// Validity windows
// ---------------------------------------------------------------------------

/**
 * Temperature range over which the Magnus and Tetens coefficients below are
 * published as valid. The field site sits nowhere near either end, so this is a
 * guard against corrupt input rather than a practical limit.
 */
export const VALID_TEMP_MIN_C = -40;
export const VALID_TEMP_MAX_C = 50;

function validTemp(tC: number | null): tC is number {
  return (
    typeof tC === 'number' &&
    Number.isFinite(tC) &&
    tC >= VALID_TEMP_MIN_C &&
    tC <= VALID_TEMP_MAX_C
  );
}

/**
 * Relative humidity must be a real percentage. 0% is rejected rather than
 * clamped: the dew point of perfectly dry air is negative infinity, and a
 * sensor reporting 0% RH in coastal Bangladesh is faulty, not arid.
 */
function validRh(rh: number | null): rh is number {
  return typeof rh === 'number' && Number.isFinite(rh) && rh > 0 && rh <= 100;
}

// ---------------------------------------------------------------------------
// Vapour pressure — Tetens, as used by FAO-56
// ---------------------------------------------------------------------------

/**
 * Tetens coefficients as published in FAO-56 equation 11:
 *
 *   es(T) = 0.6108 · exp( 17.27 · T / (T + 237.3) )
 *
 * with es in kPa and T in °C. FAO-56 is the standard reference for agronomic
 * water calculations, which is what the surrounding work is for.
 */
export const TETENS_A = 17.27;
export const TETENS_B = 237.3;
export const TETENS_ES0_KPA = 0.6108;

/** Saturation vapour pressure in kPa — the most water the air could hold. */
export function saturationVapourPressureKPa(tC: number | null): number | null {
  if (!validTemp(tC)) return null;
  return TETENS_ES0_KPA * Math.exp((TETENS_A * tC) / (tC + TETENS_B));
}

/**
 * Actual vapour pressure in kPa — FAO-56 equation 19, ea = es(T) · RH/100.
 *
 * FAO-56 prefers es(Tmin) and es(Tmax) for daily work. This is an instantaneous
 * reading from a sensor that reports T and RH at the same instant, so the
 * single-temperature form is the correct one here.
 */
export function actualVapourPressureKPa(
  tC: number | null,
  rh: number | null,
): number | null {
  const es = saturationVapourPressureKPa(tC);
  if (es === null || !validRh(rh)) return null;
  return es * (rh / 100);
}

/**
 * Vapour pressure deficit in kPa — how much drier the air is than saturation.
 *
 * The most agronomically useful quantity obtainable from this sensor set: it
 * drives transpiration and evaporative demand directly, and unlike a full
 * reference-evapotranspiration model it needs no radiation, wind or pressure
 * measurement — none of which this node has.
 */
export function vapourPressureDeficitKPa(
  tC: number | null,
  rh: number | null,
): number | null {
  const es = saturationVapourPressureKPa(tC);
  if (es === null || !validRh(rh)) return null;
  return es * (1 - rh / 100);
}

// ---------------------------------------------------------------------------
// Dew point — Magnus, Alduchov & Eskridge (1996)
// ---------------------------------------------------------------------------

/**
 * Magnus coefficients from Alduchov & Eskridge (1996), "Improved Magnus form
 * approximation of saturation vapour pressure". These are the modern
 * coefficients, with a maximum error of about ±0.35 °C over −40…+50 °C —
 * better than the older 17.27 / 237.7 pair, which is why a different pair
 * appears here than in the Tetens block above. The two serve different
 * purposes and are not interchangeable.
 */
export const MAGNUS_A = 17.625;
export const MAGNUS_B = 243.04;

/** Formula error of the Magnus form over its validity window, in °C. */
export const DEW_POINT_FORMULA_ERROR_C = 0.35;

/**
 * Dew point in °C — the temperature at which the air now present would
 * saturate. Condensation and dew form when a surface reaches it, which is why
 * it is worth having alongside the surface wetness board.
 */
export function dewPointC(
  tC: number | null,
  rh: number | null,
): number | null {
  if (!validTemp(tC) || !validRh(rh)) return null;

  const gamma = Math.log(rh / 100) + (MAGNUS_A * tC) / (MAGNUS_B + tC);
  const denominator = MAGNUS_A - gamma;
  // Unreachable for rh <= 100, but the division is guarded rather than trusted.
  if (denominator === 0) return null;

  return (MAGNUS_B * gamma) / denominator;
}

// ---------------------------------------------------------------------------
// Absolute humidity
// ---------------------------------------------------------------------------

/** Specific gas constant for water vapour, J·kg⁻¹·K⁻¹. Definitional. */
export const R_VAPOUR = 461.5;

const KELVIN_OFFSET = 273.15;

/**
 * Absolute humidity in g/m³ — the mass of water vapour per cubic metre.
 *
 * From the ideal gas law: ρv = e / (Rv · T). Note that this needs **no
 * barometric pressure assumption**, because vapour pressure is already an
 * absolute pressure. Mixing ratio and specific humidity would need one, and the
 * node has no barometer, so neither is offered here.
 */
export function absoluteHumidityGM3(
  tC: number | null,
  rh: number | null,
): number | null {
  const ea = actualVapourPressureKPa(tC, rh);
  if (ea === null || !validTemp(tC)) return null;

  const tK = tC + KELVIN_OFFSET;
  // ea kPa → Pa (×1000), then kg/m³ → g/m³ (×1000).
  return (ea * 1e6) / (R_VAPOUR * tK);
}

// ---------------------------------------------------------------------------
// Soil against air
// ---------------------------------------------------------------------------

/**
 * Soil minus air temperature, in °C. Definitional subtraction — no coefficient,
 * no assumption, no validity window beyond both readings existing.
 *
 * It earns its place as independent evidence that the DS18B20 is genuinely
 * buried: a probe lying on the surface tracks air temperature and the
 * difference stays near zero, while a buried one runs warmer at night and
 * cooler by day. That is the same question the cross-correlation lag chart
 * asks, answered a different way.
 */
export function soilAirDeltaC(
  soilC: number | null,
  airC: number | null,
): number | null {
  if (typeof soilC !== 'number' || typeof airC !== 'number') return null;
  if (!Number.isFinite(soilC) || !Number.isFinite(airC)) return null;
  return soilC - airC;
}
