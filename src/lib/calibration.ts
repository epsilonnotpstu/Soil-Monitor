import type { CalibrationModel } from './schemas';
import {
  linearFit,
  poly2Fit,
  type FitPoint,
  type LinearFit,
  type Poly2Fit,
} from './stats';

/**
 * The calibration workshop.
 *
 * Fits raw ADC → moisture %, so the predictor is the node's own raw reading and
 * the response is what the PMS-714 says the soil actually holds. The result goes
 * back into the firmware as two or three constants.
 *
 * The fit itself is the easy part. What matters here is refusing to produce one
 * that cannot be defended: a regression over eight points spanning four
 * percentage points will report a superb R² and predict nothing whatsoever. The
 * gates below exist to stop a flattering number reaching a thesis.
 */

export type CalibrationPoint = {
  /** Node raw ADC, the predictor. */
  rawAdc: number;
  /** Reference meter moisture in %, the response. */
  moisture: number;
  /** Reference row id, for drill-through. */
  id: string;
};

/**
 * Minimum points for a fit.
 *
 * ASSUMPTION (docs/ASSUMPTIONS.md): 8. Below this the app refuses outright
 * rather than printing a number the student might believe. Two points define a
 * line exactly and tell you nothing about whether the relationship is linear.
 */
export const MIN_POINTS = 8;

/**
 * Minimum span of reference moisture, in percentage points.
 *
 * ASSUMPTION: 15 pp. A calibration built entirely in the wet range extrapolates
 * blindly into the dry range, which is where the interesting agronomy is. R²
 * cannot detect this — a narrow cluster fits a line beautifully.
 */
export const MIN_RANGE_SPAN = 15;

/** Points needed before a quadratic is worth attempting at all. */
export const MIN_POINTS_POLY2 = 3;

export function toFitPoints(points: readonly CalibrationPoint[]): FitPoint[] {
  return points.map((p) => ({ x: p.rawAdc, y: p.moisture, id: p.id }));
}

export type Residual = {
  id: string;
  rawAdc: number;
  observed: number;
  predicted: number;
  /** Observed minus predicted. Positive means the fit reads low here. */
  residual: number;
};

export function residualsFor(
  points: readonly CalibrationPoint[],
  predict: (x: number) => number,
): Residual[] {
  return points.map((p) => {
    const predicted = predict(p.rawAdc);
    return {
      id: p.id,
      rawAdc: p.rawAdc,
      observed: p.moisture,
      predicted,
      residual: p.moisture - predicted,
    };
  });
}

/** Root mean squared error of the fit against the points it was fitted on. */
export function fitRmse(residuals: readonly Residual[]): number | null {
  if (residuals.length === 0) return null;
  let sum = 0;
  for (const r of residuals) sum += r.residual * r.residual;
  return Math.sqrt(sum / residuals.length);
}

export type CalibrationBlocker = 'too_few_points' | 'fit_failed';
export type CalibrationWarning = 'narrow_range' | 'few_points_for_poly2';

export type CalibrationResult =
  | {
      status: 'blocked';
      blocker: CalibrationBlocker;
      n: number;
      /** Span of reference moisture across the supplied points. */
      span: number | null;
    }
  | {
      status: 'fitted';
      model: CalibrationModel;
      fit: LinearFit | Poly2Fit;
      n: number;
      span: number;
      min: number;
      max: number;
      r2: number;
      rmse: number;
      residuals: Residual[];
      warnings: CalibrationWarning[];
      pointIds: string[];
    };

function spanOf(
  points: readonly CalibrationPoint[],
): { min: number; max: number; span: number } | null {
  if (points.length === 0) return null;
  let min = points[0]?.moisture ?? 0;
  let max = min;
  for (const p of points) {
    if (p.moisture < min) min = p.moisture;
    if (p.moisture > max) max = p.moisture;
  }
  return { min, max, span: max - min };
}

/**
 * Fit a calibration, or explain why not.
 *
 * Returns a blocked result rather than throwing, so the UI can say exactly which
 * condition failed. Warnings do not block: a narrow range still produces a
 * usable fit for the range it covers, provided the student is told.
 */
export function calibrate(
  points: readonly CalibrationPoint[],
  model: CalibrationModel,
): CalibrationResult {
  const usable = points.filter(
    (p) => Number.isFinite(p.rawAdc) && Number.isFinite(p.moisture),
  );
  const extent = spanOf(usable);

  if (usable.length < MIN_POINTS) {
    return {
      status: 'blocked',
      blocker: 'too_few_points',
      n: usable.length,
      span: extent?.span ?? null,
    };
  }

  const fitPoints = toFitPoints(usable);
  const fit = model === 'linear' ? linearFit(fitPoints) : poly2Fit(fitPoints);

  if (!fit || !extent) {
    return {
      status: 'blocked',
      blocker: 'fit_failed',
      n: usable.length,
      span: extent?.span ?? null,
    };
  }

  const residuals = residualsFor(usable, fit.predict);
  const warnings: CalibrationWarning[] = [];

  if (extent.span < MIN_RANGE_SPAN) warnings.push('narrow_range');
  // A quadratic has three parameters; fitting one to a handful of points
  // describes the noise as readily as the relationship.
  if (model === 'poly2' && usable.length < MIN_POINTS + 2) {
    warnings.push('few_points_for_poly2');
  }

  return {
    status: 'fitted',
    model,
    fit,
    n: usable.length,
    span: extent.span,
    min: extent.min,
    max: extent.max,
    r2: fit.r2,
    rmse: fitRmse(residuals) ?? 0,
    residuals,
    warnings,
    pointIds: usable.map((p) => p.id),
  };
}

/**
 * Format a float as a C++ literal.
 *
 * Six significant digits and an explicit `f` suffix: the ESP8266 and the Uno
 * both use 32-bit floats, so writing a double-precision literal would suggest a
 * resolution the hardware does not carry, and omitting the suffix makes the
 * compiler promote the arithmetic to double on some targets.
 */
export function cppFloat(value: number): string {
  if (!Number.isFinite(value)) return '0.0f';
  const formatted = value.toPrecision(6);
  // toPrecision can return exponential form; the firmware reads better without.
  const plain = formatted.includes('e')
    ? value.toFixed(8).replace(/0+$/, '').replace(/\.$/, '.0')
    : formatted;
  return `${plain}f`;
}

/**
 * Firmware constants, ready to paste.
 *
 * The header records n, R², the span and the date, because a constant with no
 * provenance is the thing nobody can defend six months later — and six months
 * later is exactly when the thesis gets written.
 */
export function firmwareConstants(
  result: Extract<CalibrationResult, { status: 'fitted' }>,
  meta: { name: string; createdIso: string },
): string {
  const header = [
    `// Mrittika calibration: ${meta.name}`,
    `// ${meta.createdIso}`,
    `// n = ${result.n}, R2 = ${result.r2.toFixed(4)}, RMSE = ${result.rmse.toFixed(3)} %`,
    `// fitted over reference moisture ${result.min.toFixed(1)}-${result.max.toFixed(1)} % (span ${result.span.toFixed(1)} pp)`,
    result.warnings.includes('narrow_range')
      ? `// WARNING: span is under ${MIN_RANGE_SPAN} pp. Do not rely on this outside the range above.`
      : null,
    '',
  ]
    .filter((line): line is string => line !== null)
    .join('\n');

  if (result.fit.kind === 'linear') {
    const [a, b] = result.fit.coefficients;
    return [
      header,
      'const bool  USE_LINEAR_FIT = true;',
      `const float FIT_A = ${cppFloat(a)};   // moisture = FIT_A * adc + FIT_B`,
      `const float FIT_B = ${cppFloat(b)};`,
    ].join('\n');
  }

  const [a, b, c] = result.fit.coefficients;
  return [
    header,
    'const bool  USE_LINEAR_FIT = false;',
    `const float FIT_A = ${cppFloat(a)};   // moisture = FIT_A*adc*adc + FIT_B*adc + FIT_C`,
    `const float FIT_B = ${cppFloat(b)};`,
    `const float FIT_C = ${cppFloat(c)};`,
  ].join('\n');
}
