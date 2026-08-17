import { describe, expect, it } from 'vitest';
import {
  blandAltman,
  comparisonSummary,
  errorStats,
  linearFit,
  mean,
  pearson,
  poly2Fit,
  referenceRange,
  sampleStandardDeviation,
  comparisonFitPoints,
  type FitPoint,
  type PairedSample,
} from './stats';

/**
 * Argument order is (reference, node) throughout, matching the module: the
 * reference meter is the predictor and the node is the response.
 */
const pair = (reference: number, node: number, id?: string): PairedSample =>
  id === undefined ? { reference, node } : { reference, node, id };

/** A fit point in predictor/response terms, for linearFit and poly2Fit. */
const fp = (x: number, y: number): FitPoint => ({ x, y });

describe('mean and standard deviation', () => {
  it('computes the mean', () => {
    expect(mean([1, 2, 3, 4])).toBe(2.5);
    expect(mean([5])).toBe(5);
  });

  it('returns null for an empty set rather than zero', () => {
    // Zero would be a claim about the data. There is no data.
    expect(mean([])).toBeNull();
  });

  it('uses Bessel’s correction, dividing by n-1', () => {
    // Population SD of [2,4,4,4,5,5,7,9] is 2; the sample SD is larger.
    const values = [2, 4, 4, 4, 5, 5, 7, 9];
    expect(sampleStandardDeviation(values)).toBeCloseTo(2.13809, 4);
  });

  it('needs at least two values for a spread', () => {
    expect(sampleStandardDeviation([5])).toBeNull();
    expect(sampleStandardDeviation([])).toBeNull();
  });
});

describe('pearson correlation', () => {
  it('is 1 for a perfect positive relationship', () => {
    expect(
      pearson([pair(1, 2), pair(2, 4), pair(3, 6), pair(4, 8)]),
    ).toBeCloseTo(1, 10);
  });

  it('is -1 for a perfect inverse relationship', () => {
    expect(
      pearson([pair(1, 8), pair(2, 6), pair(3, 4), pair(4, 2)]),
    ).toBeCloseTo(-1, 10);
  });

  it('matches an independently computed value', () => {
    // Cross-checked against simple-statistics' sampleCorrelation, which returns
    // 0.9402561526802479 for these pairs — agreement to 15 significant figures.
    const samples = [
      pair(1, 2),
      pair(2, 3),
      pair(3, 5),
      pair(4, 4),
      pair(5, 6),
      pair(6, 8),
    ];
    expect(pearson(samples)).toBeCloseTo(0.94025615268, 10);
  });

  it('squares to the r-squared of the same linear fit', () => {
    const samples = [
      pair(1, 2),
      pair(2, 3),
      pair(3, 5),
      pair(4, 4),
      pair(5, 6),
      pair(6, 8),
    ];
    const r = pearson(samples) ?? 0;
    // For simple linear regression these are equivalent; computing r² from
    // residuals independently is a check that both routes agree.
    const points = comparisonFitPoints(samples);
    expect(r * r).toBeCloseTo(linearFit(points)?.r2 ?? 0, 10);
    expect(linearFit(points)?.r2).toBeCloseTo(0.88408163265, 10);
  });

  it('is null, not zero, when one variable never varies', () => {
    // Correlation is undefined here. Zero would assert "no relationship",
    // which is a different and much stronger claim.
    expect(pearson([pair(5, 1), pair(5, 2), pair(5, 3)])).toBeNull();
  });

  it('needs at least two pairs', () => {
    expect(pearson([pair(1, 1)])).toBeNull();
    expect(pearson([])).toBeNull();
  });
});

describe('linear fit', () => {
  it('recovers an exact line', () => {
    const fit = linearFit([fp(0, 1), fp(1, 3), fp(2, 5), fp(3, 7)]);
    expect(fit?.slope).toBeCloseTo(2, 10);
    expect(fit?.intercept).toBeCloseTo(1, 10);
    expect(fit?.r2).toBeCloseTo(1, 10);
    expect(fit?.n).toBe(4);
  });

  it('stores coefficients highest order first', () => {
    const fit = linearFit([fp(0, 1), fp(1, 3)]);
    expect(fit?.coefficients).toEqual([2, 1]);
  });

  it('predicts from the fitted line', () => {
    const fit = linearFit([fp(0, 1), fp(1, 3), fp(2, 5)]);
    expect(fit?.predict(10)).toBeCloseTo(21, 10);
  });

  it('handles a realistic ADC-to-moisture inverse relationship', () => {
    // The calibration direction: raw ADC is the predictor and moisture the
    // response. Wetter soil conducts better, so moisture falls as ADC rises.
    const fit = linearFit([fp(300, 45), fp(400, 38), fp(500, 31), fp(600, 24)]);
    expect(fit?.slope).toBeCloseTo(-0.07, 10);
    expect(fit?.r2).toBeCloseTo(1, 10);
  });

  it('returns null when every x is identical', () => {
    expect(linearFit([fp(5, 1), fp(5, 2), fp(5, 3)])).toBeNull();
  });

  it('returns null below two pairs', () => {
    expect(linearFit([fp(1, 1)])).toBeNull();
  });

  it('reports r-squared below 1 for scattered data', () => {
    const fit = linearFit([fp(1, 2), fp(2, 3), fp(3, 5), fp(4, 4), fp(5, 6)]);
    expect(fit?.r2).toBeGreaterThan(0.7);
    expect(fit?.r2).toBeLessThan(1);
  });
});

describe('quadratic fit', () => {
  it('recovers an exact parabola', () => {
    // y = 2x² - 3x + 1
    const samples = [-2, -1, 0, 1, 2, 3].map((x) =>
      fp(x, 2 * x * x - 3 * x + 1),
    );
    const fit = poly2Fit(samples);
    expect(fit?.coefficients[0]).toBeCloseTo(2, 8);
    expect(fit?.coefficients[1]).toBeCloseTo(-3, 8);
    expect(fit?.coefficients[2]).toBeCloseTo(1, 8);
    expect(fit?.r2).toBeCloseTo(1, 8);
  });

  it('stays stable at raw ADC magnitudes', () => {
    // Centring matters: uncentred, x⁴ reaches 1e11 here and the normal
    // equations become too ill-conditioned to solve reliably.
    const samples = [450, 500, 550, 600, 650, 700].map((x) =>
      fp(x, 0.0002 * x * x - 0.34 * x + 180),
    );
    const fit = poly2Fit(samples);
    expect(fit?.coefficients[0]).toBeCloseTo(0.0002, 8);
    expect(fit?.coefficients[1]).toBeCloseTo(-0.34, 6);
    expect(fit?.r2).toBeCloseTo(1, 6);
  });

  it('predicts in original x units, not centred ones', () => {
    const samples = [450, 500, 550, 600, 650].map((x) =>
      fp(x, 0.0002 * x * x - 0.34 * x + 180),
    );
    const fit = poly2Fit(samples);
    expect(fit?.predict(500)).toBeCloseTo(
      0.0002 * 250000 - 0.34 * 500 + 180,
      6,
    );
  });

  it('needs at least three pairs', () => {
    expect(poly2Fit([fp(1, 1), fp(2, 2)])).toBeNull();
  });

  it('returns null for a degenerate system', () => {
    expect(poly2Fit([fp(5, 1), fp(5, 2), fp(5, 3)])).toBeNull();
  });
});

describe('error statistics', () => {
  it('reports zero error for identical methods', () => {
    const stats = errorStats([pair(10, 10), pair(20, 20)]);
    expect(stats?.rmse).toBe(0);
    expect(stats?.mae).toBe(0);
    expect(stats?.bias).toBe(0);
  });

  it('signs the bias so a high-reading node is positive', () => {
    // Node reads 2 above the reference every time.
    const stats = errorStats([pair(10, 12), pair(20, 22), pair(30, 32)]);
    expect(stats?.bias).toBeCloseTo(2, 10);
    expect(stats?.mae).toBeCloseTo(2, 10);
    expect(stats?.rmse).toBeCloseTo(2, 10);
  });

  it('signs the bias negative when the node reads low', () => {
    const stats = errorStats([pair(10, 8), pair(20, 18)]);
    expect(stats?.bias).toBeCloseTo(-2, 10);
  });

  it('distinguishes RMSE from MAE when errors are uneven', () => {
    // RMSE punishes the large error more than MAE does.
    const stats = errorStats([pair(10, 10), pair(10, 10), pair(10, 16)]);
    expect(stats?.mae).toBeCloseTo(2, 10);
    expect(stats?.rmse).toBeCloseTo(3.4641, 4);
    expect(stats?.rmse).toBeGreaterThan(stats?.mae ?? 0);
  });

  it('lets opposite errors cancel in the bias but not in MAE', () => {
    // This is exactly why both are reported: a bias of zero here would
    // otherwise suggest perfect agreement.
    const stats = errorStats([pair(10, 15), pair(10, 5)]);
    expect(stats?.bias).toBeCloseTo(0, 10);
    expect(stats?.mae).toBeCloseTo(5, 10);
  });

  it('returns null with no pairs', () => {
    expect(errorStats([])).toBeNull();
  });
});

describe('Bland-Altman', () => {
  it('plots the mean against the difference', () => {
    const result = blandAltman([pair(10, 12), pair(20, 22)]);
    expect(result?.points[0]).toEqual({ mean: 11, difference: 2 });
    expect(result?.points[1]).toEqual({ mean: 21, difference: 2 });
  });

  it('computes bias and limits of agreement at ±1.96 SD', () => {
    const result = blandAltman([
      pair(10, 11),
      pair(20, 22),
      pair(30, 29),
      pair(40, 42),
    ]);
    // Differences: 1, 2, -1, 2. Mean 1, sample SD 1.4142.
    expect(result?.bias).toBeCloseTo(1, 10);
    expect(result?.sdDifference).toBeCloseTo(1.41421, 4);
    expect(result?.upperLoA).toBeCloseTo(1 + 1.96 * 1.41421, 4);
    expect(result?.lowerLoA).toBeCloseTo(1 - 1.96 * 1.41421, 4);
  });

  it('collapses the limits onto the bias when agreement is perfect', () => {
    const result = blandAltman([pair(10, 12), pair(20, 22), pair(30, 32)]);
    expect(result?.sdDifference).toBeCloseTo(0, 10);
    expect(result?.upperLoA).toBeCloseTo(2, 10);
    expect(result?.lowerLoA).toBeCloseTo(2, 10);
  });

  it('exposes what correlation hides', () => {
    // A node reading exactly 10% high correlates perfectly with the reference
    // while agreeing with it not at all. r says 1.0; the bias says otherwise.
    const samples = [10, 20, 30, 40].map((y) => pair(y, y * 1.1));
    expect(pearson(samples)).toBeCloseTo(1, 10);
    const result = blandAltman(samples);
    expect(result?.bias).toBeGreaterThan(2);
  });

  it('carries point ids through for drill-through', () => {
    const result = blandAltman([pair(10, 12, 'row-7')]);
    expect(result).toBeNull(); // one pair has no spread
    const two = blandAltman([pair(10, 12, 'row-7'), pair(20, 22, 'row-8')]);
    expect(two?.points[0]?.id).toBe('row-7');
  });

  it('needs at least two pairs', () => {
    expect(blandAltman([pair(1, 1)])).toBeNull();
  });
});

describe('reference range', () => {
  it('reports the span of the reference values', () => {
    expect(referenceRange([pair(20, 1), pair(35, 2), pair(28, 3)])).toEqual({
      min: 20,
      max: 35,
      span: 15,
    });
  });

  it('is null with no pairs', () => {
    expect(referenceRange([])).toBeNull();
  });
});

describe('comparison summary', () => {
  it('reports every statistic together', () => {
    const samples = [
      pair(20, 21),
      pair(30, 31),
      pair(40, 39),
      pair(50, 52),
      pair(60, 58),
    ];
    const summary = comparisonSummary(samples);

    expect(summary.n).toBe(5);
    expect(summary.pearsonR).not.toBeNull();
    expect(summary.r2).not.toBeNull();
    expect(summary.slope).not.toBeNull();
    expect(summary.rmse).not.toBeNull();
    expect(summary.mae).not.toBeNull();
    expect(summary.bias).not.toBeNull();
    expect(summary.upperLoA).not.toBeNull();
    expect(summary.range?.span).toBe(40);
  });

  it('degrades to nulls rather than NaN when there is no data', () => {
    // A NaN reaching a chart renders as a blank axis and reads as a bug.
    const summary = comparisonSummary([]);
    expect(summary.n).toBe(0);
    expect(summary.pearsonR).toBeNull();
    expect(summary.r2).toBeNull();
    expect(summary.rmse).toBeNull();
    expect(summary.upperLoA).toBeNull();
    expect(summary.range).toBeNull();
  });

  it('ignores non-finite pairs instead of poisoning every statistic', () => {
    const summary = comparisonSummary([
      pair(10, 10),
      pair(20, Number.NaN),
      pair(30, 30),
    ]);
    expect(summary.n).toBe(2);
    expect(summary.rmse).toBe(0);
  });
});
