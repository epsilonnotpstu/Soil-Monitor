import { describe, expect, it } from 'vitest';
import {
  calibrate,
  cppFloat,
  firmwareConstants,
  fitRmse,
  MIN_POINTS,
  MIN_RANGE_SPAN,
  residualsFor,
  type CalibrationPoint,
} from './calibration';

/** A realistic set: raw ADC falls as moisture rises. */
function ramp(count: number, spanPp = 24): CalibrationPoint[] {
  return Array.from({ length: count }, (_, i) => {
    const moisture = 22 + (spanPp * i) / Math.max(1, count - 1);
    return {
      id: `r-${i}`,
      moisture,
      rawAdc: Math.round(900 - moisture * 8),
    };
  });
}

describe('the refusal gates', () => {
  it('refuses to fit below eight points', () => {
    // Two points define a line exactly and say nothing about linearity.
    const result = calibrate(ramp(7), 'linear');
    expect(result.status).toBe('blocked');
    if (result.status !== 'blocked') throw new Error('expected blocked');
    expect(result.blocker).toBe('too_few_points');
    expect(result.n).toBe(7);
  });

  it('fits at exactly eight points', () => {
    const result = calibrate(ramp(MIN_POINTS), 'linear');
    expect(result.status).toBe('fitted');
  });

  it('reports the blocker rather than throwing', () => {
    const result = calibrate([], 'linear');
    expect(result.status).toBe('blocked');
    if (result.status !== 'blocked') throw new Error('expected blocked');
    expect(result.n).toBe(0);
    expect(result.span).toBeNull();
  });

  it('blocks when every raw ADC is identical', () => {
    const points: CalibrationPoint[] = Array.from({ length: 10 }, (_, i) => ({
      id: `r-${i}`,
      rawAdc: 650,
      moisture: 20 + i,
    }));
    const result = calibrate(points, 'linear');
    expect(result.status).toBe('blocked');
    if (result.status !== 'blocked') throw new Error('expected blocked');
    expect(result.blocker).toBe('fit_failed');
  });

  it('ignores non-finite points when counting toward the minimum', () => {
    const points = [
      ...ramp(7),
      { id: 'bad', rawAdc: Number.NaN, moisture: 30 },
    ];
    const result = calibrate(points, 'linear');
    expect(result.status).toBe('blocked');
    if (result.status !== 'blocked') throw new Error('expected blocked');
    expect(result.n).toBe(7);
  });
});

describe('the narrow-range warning', () => {
  it('warns when the span is under 15 percentage points', () => {
    // A cluster in the wet range fits a line beautifully and predicts nothing
    // in the dry range. R² cannot see this; the span can.
    const result = calibrate(ramp(12, 6), 'linear');
    expect(result.status).toBe('fitted');
    if (result.status !== 'fitted') throw new Error('expected fitted');
    expect(result.warnings).toContain('narrow_range');
    // The point of the warning: R² still looks excellent.
    expect(result.r2).toBeGreaterThan(0.99);
    expect(result.span).toBeLessThan(MIN_RANGE_SPAN);
  });

  it('does not warn over a wide range', () => {
    const result = calibrate(ramp(12, 24), 'linear');
    if (result.status !== 'fitted') throw new Error('expected fitted');
    expect(result.warnings).not.toContain('narrow_range');
  });

  it('warns but does not block, so a usable fit is still produced', () => {
    const result = calibrate(ramp(12, 6), 'linear');
    if (result.status !== 'fitted') throw new Error('expected fitted');
    expect(result.fit.predict(700)).toBeTypeOf('number');
  });

  it('warns when a quadratic is fitted to few points', () => {
    const result = calibrate(ramp(9, 24), 'poly2');
    if (result.status !== 'fitted') throw new Error('expected fitted');
    expect(result.warnings).toContain('few_points_for_poly2');
  });
});

describe('the fit itself', () => {
  it('recovers the relationship it was given', () => {
    const result = calibrate(ramp(12, 24), 'linear');
    if (result.status !== 'fitted') throw new Error('expected fitted');
    // moisture = (900 - adc) / 8, so slope is -0.125 in ADC units.
    expect(result.fit.coefficients[0]).toBeCloseTo(-0.125, 2);
    expect(result.r2).toBeGreaterThan(0.99);
  });

  it('records the ids of the points it used', () => {
    const result = calibrate(ramp(10), 'linear');
    if (result.status !== 'fitted') throw new Error('expected fitted');
    expect(result.pointIds).toHaveLength(10);
    expect(result.pointIds[0]).toBe('r-0');
  });

  it('reports the covered range, not just the span', () => {
    const result = calibrate(ramp(10, 20), 'linear');
    if (result.status !== 'fitted') throw new Error('expected fitted');
    expect(result.min).toBeCloseTo(22, 6);
    expect(result.max).toBeCloseTo(42, 6);
    expect(result.span).toBeCloseTo(20, 6);
  });
});

describe('residuals', () => {
  it('signs a residual so a low-reading fit is positive', () => {
    const points: CalibrationPoint[] = [{ id: 'a', rawAdc: 100, moisture: 12 }];
    const residuals = residualsFor(points, () => 10);
    expect(residuals[0]?.residual).toBe(2);
    expect(residuals[0]?.predicted).toBe(10);
    expect(residuals[0]?.observed).toBe(12);
  });

  it('reveals curvature a linear fit hides', () => {
    // A genuinely quadratic relationship still yields a high linear R², but the
    // residuals arch: negative at the ends, positive in the middle.
    const points: CalibrationPoint[] = Array.from({ length: 12 }, (_, i) => {
      const adc = 400 + i * 30;
      return { id: `r-${i}`, rawAdc: adc, moisture: 60 - 0.00012 * adc * adc };
    });

    const result = calibrate(points, 'linear');
    if (result.status !== 'fitted') throw new Error('expected fitted');
    expect(result.r2).toBeGreaterThan(0.95);

    const first = result.residuals[0]?.residual ?? 0;
    const middle = result.residuals[6]?.residual ?? 0;
    const last = result.residuals[11]?.residual ?? 0;

    // The line is a chord across a concave-down curve, so the curve sits above
    // it in the middle and below it at both ends. That arch is the signal a
    // straight line is the wrong model — and it is invisible in R².
    expect(first).toBeLessThan(0);
    expect(last).toBeLessThan(0);
    expect(middle).toBeGreaterThan(0);
    expect(middle).toBeGreaterThan(first);
    expect(middle).toBeGreaterThan(last);
  });

  it('leaves a quadratic fit with essentially no residual', () => {
    const points: CalibrationPoint[] = Array.from({ length: 12 }, (_, i) => {
      const adc = 400 + i * 30;
      return { id: `r-${i}`, rawAdc: adc, moisture: 60 - 0.00012 * adc * adc };
    });
    const result = calibrate(points, 'poly2');
    if (result.status !== 'fitted') throw new Error('expected fitted');
    expect(result.rmse).toBeLessThan(1e-6);
  });

  it('computes RMSE over the fitted points', () => {
    expect(
      fitRmse([
        { id: 'a', rawAdc: 1, observed: 2, predicted: 0, residual: 2 },
        { id: 'b', rawAdc: 2, observed: 0, predicted: 2, residual: -2 },
      ]),
    ).toBeCloseTo(2, 10);
    expect(fitRmse([])).toBeNull();
  });
});

describe('C++ literals', () => {
  it('suffixes floats so the firmware does not promote to double', () => {
    expect(cppFloat(-0.0625)).toBe('-0.0625000f');
    expect(cppFloat(51.2)).toBe('51.2000f');
  });

  it('avoids exponential notation, which reads badly in firmware', () => {
    expect(cppFloat(0.00012)).not.toContain('e');
    expect(cppFloat(0.00012)).toContain('f');
  });

  it('survives a non-finite coefficient', () => {
    expect(cppFloat(Number.NaN)).toBe('0.0f');
  });
});

describe('firmware constants', () => {
  const meta = {
    name: 'Aug field set',
    createdIso: '2026-08-17T10:00:00.000Z',
  };

  it('emits the linear form with both constants', () => {
    const result = calibrate(ramp(12, 24), 'linear');
    if (result.status !== 'fitted') throw new Error('expected fitted');

    const code = firmwareConstants(result, meta);
    expect(code).toContain('const bool  USE_LINEAR_FIT = true;');
    expect(code).toContain('const float FIT_A =');
    expect(code).toContain('const float FIT_B =');
    expect(code).not.toContain('FIT_C');
  });

  it('emits the quadratic form with three constants', () => {
    const result = calibrate(ramp(14, 24), 'poly2');
    if (result.status !== 'fitted') throw new Error('expected fitted');

    const code = firmwareConstants(result, meta);
    expect(code).toContain('const bool  USE_LINEAR_FIT = false;');
    expect(code).toContain('const float FIT_C =');
  });

  it('records provenance, so a constant can be defended later', () => {
    const result = calibrate(ramp(12, 24), 'linear');
    if (result.status !== 'fitted') throw new Error('expected fitted');

    const code = firmwareConstants(result, meta);
    expect(code).toContain('Aug field set');
    expect(code).toContain('n = 12');
    expect(code).toContain('R2 =');
    expect(code).toContain('span');
  });

  it('carries the narrow-range warning into the pasted code', () => {
    // The warning has to travel with the constants. Someone reading the
    // firmware months later will not have this screen in front of them.
    const result = calibrate(ramp(12, 6), 'linear');
    if (result.status !== 'fitted') throw new Error('expected fitted');

    const code = firmwareConstants(result, meta);
    expect(code).toContain('WARNING');
    expect(code).toContain('Do not rely on this outside');
  });

  it('omits the warning when the range is wide', () => {
    const result = calibrate(ramp(12, 24), 'linear');
    if (result.status !== 'fitted') throw new Error('expected fitted');
    expect(firmwareConstants(result, meta)).not.toContain('WARNING');
  });
});
