/**
 * Regression and error statistics for method comparison.
 *
 * Every number an examiner might ask about is computed here, in one tested
 * module, never inline in a component. A statistic that is quietly wrong is the
 * worst failure this app can have: it looks authoritative and it ends up in a
 * thesis.
 *
 * Conventions used throughout, and stated wherever a result is displayed:
 *
 *   reference = the handheld meter, treated as the predictor (the x axis)
 *   node      = the cheap sensor being assessed, the response (the y axis)
 *
 * So `linearFit` answers "given a reference reading, what does the node say",
 * a slope of 1.0 means the node tracks the reference exactly, and a positive
 * bias means the node reads HIGHER than the reference.
 *
 * The fields are named rather than called x and y on purpose. An earlier
 * version used x/y and the scatter plot drew a regression fitted in the
 * opposite direction to the axes it was plotted against — a line that looked
 * entirely plausible and was wrong. Names make that mistake impossible to write.
 *
 * Functions return `null` rather than NaN when there is not enough data. A NaN
 * that reaches a chart renders as a blank axis or a missing point and looks like
 * a rendering bug; an explicit null forces the caller to say "not enough data".
 */

export type PairedSample = {
  /** Reference meter value — the predictor. */
  reference: number;
  /** Node value — the response. */
  node: number;
  /** Identifier for drilling back to the underlying records. */
  id?: string;
};

/**
 * A point to fit a curve through, in explicit predictor/response terms.
 *
 * `linearFit` and `poly2Fit` work on these rather than on PairedSample, because
 * they serve two different jobs with different predictors. Method comparison
 * fits node against the reference meter; calibration fits reference moisture
 * against the node's raw ADC, where no "reference meter value" sits on the x
 * axis at all. Naming the axes by role keeps both honest.
 */
export type FitPoint = {
  /** Predictor — the x axis. */
  x: number;
  /** Response — the y axis. */
  y: number;
  id?: string;
};

/**
 * Fit points for a method comparison: the reference meter predicts the node.
 *
 * Any chart drawing this fit must plot reference on x and node on y. Fitting one
 * way and plotting the other yields a plausible, wrong line.
 */
export function comparisonFitPoints(
  samples: readonly PairedSample[],
): FitPoint[] {
  return samples.map((s) => ({
    x: s.reference,
    y: s.node,
    ...(s.id === undefined ? {} : { id: s.id }),
  }));
}

function finitePoints(points: readonly FitPoint[]): FitPoint[] {
  return points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
}

function finitePairs(samples: readonly PairedSample[]): PairedSample[] {
  return samples.filter(
    (s) => Number.isFinite(s.reference) && Number.isFinite(s.node),
  );
}

export function mean(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  let total = 0;
  for (const value of values) total += value;
  return total / values.length;
}

/**
 * Sample standard deviation, dividing by n-1.
 *
 * Bessel's correction is the right choice here: these readings are a sample of
 * the plot's possible measurements, not the entire population. Using n would
 * understate the spread and therefore report limits of agreement that are
 * narrower than the data supports.
 */
export function sampleStandardDeviation(
  values: readonly number[],
): number | null {
  if (values.length < 2) return null;
  const m = mean(values);
  if (m === null) return null;

  let sum = 0;
  for (const value of values) sum += (value - m) ** 2;
  return Math.sqrt(sum / (values.length - 1));
}

/** Pearson correlation coefficient, or null below two usable pairs. */
export function pearson(samples: readonly PairedSample[]): number | null {
  const pairs = finitePairs(samples);
  if (pairs.length < 2) return null;

  const mx = mean(pairs.map((p) => p.reference));
  const my = mean(pairs.map((p) => p.node));
  if (mx === null || my === null) return null;

  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const { reference, node } of pairs) {
    const dx = reference - mx;
    const dy = node - my;
    sxy += dx * dy;
    sxx += dx * dx;
    syy += dy * dy;
  }

  const denominator = Math.sqrt(sxx * syy);
  // Happens when one variable never varies. A correlation is undefined then,
  // not zero — zero would assert "no relationship", which is a real claim.
  if (denominator === 0) return null;

  return sxy / denominator;
}

/**
 * Coefficient of determination from residuals.
 *
 * Computed as 1 - SS_res/SS_tot rather than as r², so the same definition holds
 * for the quadratic fit, where they are not equivalent.
 */
function rSquaredFromResiduals(
  points: readonly FitPoint[],
  predict: (x: number) => number,
): number | null {
  const my = mean(points.map((p) => p.y));
  if (my === null) return null;

  let ssRes = 0;
  let ssTot = 0;
  for (const { x, y } of points) {
    ssRes += (y - predict(x)) ** 2;
    ssTot += (y - my) ** 2;
  }

  if (ssTot === 0) return null;
  return 1 - ssRes / ssTot;
}

export type LinearFit = {
  kind: 'linear';
  slope: number;
  intercept: number;
  r2: number;
  n: number;
  /** Highest order first, matching the Calibration_Runs storage format. */
  coefficients: [number, number];
  predict: (x: number) => number;
};

/** Ordinary least squares y = slope·x + intercept. */
export function linearFit(points: readonly FitPoint[]): LinearFit | null {
  const pairs = finitePoints(points);
  if (pairs.length < 2) return null;

  const mx = mean(pairs.map((p) => p.x));
  const my = mean(pairs.map((p) => p.y));
  if (mx === null || my === null) return null;

  let sxy = 0;
  let sxx = 0;
  for (const { x, y } of pairs) {
    sxy += (x - mx) * (y - my);
    sxx += (x - mx) ** 2;
  }

  // Every x identical: a vertical relationship has no least-squares line.
  if (sxx === 0) return null;

  const slope = sxy / sxx;
  const intercept = my - slope * mx;
  const predict = (x: number) => slope * x + intercept;

  return {
    kind: 'linear',
    slope,
    intercept,
    r2: rSquaredFromResiduals(pairs, predict) ?? 0,
    n: pairs.length,
    coefficients: [slope, intercept],
    predict,
  };
}

export type Poly2Fit = {
  kind: 'poly2';
  /** Highest order first: a·x² + b·x + c. */
  coefficients: [number, number, number];
  r2: number;
  n: number;
  predict: (x: number) => number;
};

/**
 * Solve a small linear system by Gaussian elimination with partial pivoting.
 * Returns null for a singular system rather than producing infinities.
 */
function solve(matrix: number[][], rhs: number[]): number[] | null {
  const n = rhs.length;
  const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);

  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let row = col + 1; row < n; row += 1) {
      if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
        pivot = row;
      }
    }

    const pivotRow = a[pivot];
    const currentRow = a[col];
    if (!pivotRow || !currentRow) return null;
    if (Math.abs(pivotRow[col] ?? 0) < 1e-12) return null;

    a[pivot] = currentRow;
    a[col] = pivotRow;

    const lead = a[col];
    if (!lead) return null;
    const leadValue = lead[col] ?? 0;

    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const target = a[row];
      if (!target) continue;
      const factor = (target[col] ?? 0) / leadValue;
      for (let k = col; k <= n; k += 1) {
        target[k] = (target[k] ?? 0) - factor * (lead[k] ?? 0);
      }
    }
  }

  return a.map((row, i) => (row[n] ?? 0) / (row[i] ?? 1));
}

/**
 * Second-order least squares y = a·x² + b·x + c.
 *
 * x is centred before solving. Raw ADC values sit around 500-700, so x⁴ terms
 * reach 10¹¹ and the normal-equation matrix becomes badly conditioned; centring
 * keeps the solve numerically stable. The returned coefficients are transformed
 * back to the original x, so callers and the emitted firmware constants work in
 * raw ADC units.
 */
export function poly2Fit(points: readonly FitPoint[]): Poly2Fit | null {
  const pairs = finitePoints(points);
  if (pairs.length < 3) return null;

  const mx = mean(pairs.map((p) => p.x));
  if (mx === null) return null;

  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  let s3 = 0;
  let s4 = 0;
  let t0 = 0;
  let t1 = 0;
  let t2 = 0;

  for (const { x, y } of pairs) {
    const u = x - mx;
    const u2 = u * u;
    s0 += 1;
    s1 += u;
    s2 += u2;
    s3 += u2 * u;
    s4 += u2 * u2;
    t0 += y;
    t1 += u * y;
    t2 += u2 * y;
  }

  const solved = solve(
    [
      [s0, s1, s2],
      [s1, s2, s3],
      [s2, s3, s4],
    ],
    [t0, t1, t2],
  );
  if (!solved) return null;

  const [c0 = 0, c1 = 0, c2 = 0] = solved;

  // y = c2·(x-mx)² + c1·(x-mx) + c0  expanded back into powers of x.
  const a = c2;
  const b = c1 - 2 * c2 * mx;
  const c = c0 - c1 * mx + c2 * mx * mx;

  const predict = (x: number) => a * x * x + b * x + c;

  return {
    kind: 'poly2',
    coefficients: [a, b, c],
    r2: rSquaredFromResiduals(pairs, predict) ?? 0,
    n: pairs.length,
    predict,
  };
}

export type ErrorStats = {
  n: number;
  /** Root mean squared error of node against reference. */
  rmse: number;
  /** Mean absolute error. */
  mae: number;
  /** Mean signed difference. Positive means the node reads high. */
  bias: number;
};

export function errorStats(
  samples: readonly PairedSample[],
): ErrorStats | null {
  const pairs = finitePairs(samples);
  if (pairs.length === 0) return null;

  let squared = 0;
  let absolute = 0;
  let signed = 0;

  for (const { reference, node } of pairs) {
    const difference = node - reference;
    squared += difference * difference;
    absolute += Math.abs(difference);
    signed += difference;
  }

  return {
    n: pairs.length,
    rmse: Math.sqrt(squared / pairs.length),
    mae: absolute / pairs.length,
    bias: signed / pairs.length,
  };
}

export type BlandAltmanPoint = {
  /** Mean of the two methods — the best available estimate of the true value. */
  mean: number;
  /** Node minus reference. */
  difference: number;
  id?: string;
};

export type BlandAltman = {
  n: number;
  bias: number;
  sdDifference: number;
  upperLoA: number;
  lowerLoA: number;
  points: BlandAltmanPoint[];
};

/**
 * Bland–Altman agreement.
 *
 * Plots the mean of the two methods against their difference, with limits of
 * agreement at bias ± 1.96 SD. This is the standard way to present a method
 * comparison, and it answers a question correlation cannot: a node that reads
 * exactly 10% high correlates almost perfectly with the reference while
 * agreeing with it not at all.
 *
 * The 1.96 multiplier is the normal-theory 95% interval. It assumes the
 * differences are roughly normally distributed — worth eyeballing on the plot
 * before quoting the limits.
 */
export const LOA_MULTIPLIER = 1.96;

export function blandAltman(
  samples: readonly PairedSample[],
): BlandAltman | null {
  const pairs = finitePairs(samples);
  if (pairs.length < 2) return null;

  const points: BlandAltmanPoint[] = pairs.map((p) => ({
    mean: (p.node + p.reference) / 2,
    difference: p.node - p.reference,
    ...(p.id === undefined ? {} : { id: p.id }),
  }));

  const differences = points.map((p) => p.difference);
  const bias = mean(differences);
  const sd = sampleStandardDeviation(differences);
  if (bias === null || sd === null) return null;

  return {
    n: pairs.length,
    bias,
    sdDifference: sd,
    upperLoA: bias + LOA_MULTIPLIER * sd,
    lowerLoA: bias - LOA_MULTIPLIER * sd,
    points,
  };
}

/** Span of the reference values, used to judge whether a fit is defensible. */
export function referenceRange(
  samples: readonly PairedSample[],
): { min: number; max: number; span: number } | null {
  const pairs = finitePairs(samples);
  if (pairs.length === 0) return null;

  let min = pairs[0]?.reference ?? 0;
  let max = min;
  for (const { reference } of pairs) {
    if (reference < min) min = reference;
    if (reference > max) max = reference;
  }

  return { min, max, span: max - min };
}

export type ComparisonSummary = {
  n: number;
  pearsonR: number | null;
  r2: number | null;
  slope: number | null;
  intercept: number | null;
  rmse: number | null;
  mae: number | null;
  bias: number | null;
  upperLoA: number | null;
  lowerLoA: number | null;
  sdDifference: number | null;
  range: { min: number; max: number; span: number } | null;
};

/** Everything the statistics panel shows, computed once. */
export function comparisonSummary(
  samples: readonly PairedSample[],
): ComparisonSummary {
  const pairs = finitePairs(samples);
  const fit = linearFit(comparisonFitPoints(pairs));
  const errors = errorStats(pairs);
  const agreement = blandAltman(pairs);

  return {
    n: pairs.length,
    pearsonR: pearson(pairs),
    r2: fit?.r2 ?? null,
    slope: fit?.slope ?? null,
    intercept: fit?.intercept ?? null,
    rmse: errors?.rmse ?? null,
    mae: errors?.mae ?? null,
    bias: errors?.bias ?? null,
    upperLoA: agreement?.upperLoA ?? null,
    lowerLoA: agreement?.lowerLoA ?? null,
    sdDifference: agreement?.sdDifference ?? null,
    range: referenceRange(pairs),
  };
}
