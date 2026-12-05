/**
 * Statistics used by both simulations. Ported line for line from demo/index.html:
 * keep the operation order when editing, or the golden test will drift.
 */

export const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));

export const avg = (a: readonly number[]): number => a.reduce((s, x) => s + x, 0) / a.length;

/** Population standard deviation (overview page). */
export function sdPop(a: readonly number[]): number {
  const m = avg(a);
  return Math.sqrt(avg(a.map((x) => (x - m) ** 2)));
}

/** Sample standard deviation, n − 1 (lab experiment). */
export function sdSample(a: readonly number[]): number {
  const m = avg(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
}

/** Overview percentile: the sorted value at index ⌊p·n⌋. */
export function pct(a: readonly number[], p: number): number {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
}

/** Lab percentile: the sorted value at index ⌊p·(n − 1)⌋. The two pages differ; both are kept. */
export function pq(a: readonly number[], p: number): number {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(p * (s.length - 1))];
}

export interface OlsFit {
  /** Intercept first, then one coefficient per column of X. */
  b: number[];
  se: number[];
}

/** Least squares with an intercept, solved by Gauss–Jordan inversion of XᵀX. */
export function ols(X: readonly (readonly number[])[], y: readonly number[]): OlsFit {
  const n = y.length,
    k = X[0].length + 1,
    A = X.map((r) => [1, ...r]);
  const M = [...Array(k)].map((_, i) => [...Array(k)].map((_, j) => A.reduce((s, r) => s + r[i] * r[j], 0)));
  const inv = M.map((r, i) => [...r, ...[...Array(k)].map((_, j) => Number(i === j))]);
  for (let i = 0; i < k; i++) {
    const p = inv[i][i];
    for (let j = 0; j < 2 * k; j++) inv[i][j] /= p;
    for (let r = 0; r < k; r++)
      if (r !== i) {
        const f = inv[r][i];
        for (let j = 0; j < 2 * k; j++) inv[r][j] -= f * inv[i][j];
      }
  }
  const I = inv.map((r) => r.slice(k));
  const xty = [...Array(k)].map((_, i) => A.reduce((s, r, t) => s + r[i] * y[t], 0));
  const b = I.map((r) => r.reduce((s, v, j) => s + v * xty[j], 0));
  const res = y.map((v, t) => v - A[t].reduce((s, a, j) => s + a * b[j], 0));
  const s2 = res.reduce((s, r) => s + r * r, 0) / (n - k);
  return { b, se: I.map((r, i) => Math.sqrt(s2 * r[i])) };
}

/** Abramowitz–Stegun 7.1.26 approximation of the error function. */
export function erf(x: number): number {
  const s = Math.sign(x);
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x));
}

/** How much the literature prior counts next to personal data (power prior a₀). */
export const A0 = 0.3;

export interface Posterior {
  /** Posterior mean and sd. */
  m: number;
  s: number;
  /** Personal estimate and its standard error. */
  bh: number;
  se: number;
  /** Literature prior mean and sd. */
  mu: number;
  s0: number;
}

/** Conjugate Normal update: prior N(μ₀, σ₀²) down-weighted by a₀, data β̂ ± se. */
export function posterior(mu: number, s0: number, bh: number, se: number, a0 = A0): Posterior {
  const pp = a0 / s0 ** 2,
    pd = 1 / se ** 2,
    v = 1 / (pp + pd);
  return { m: v * (pp * mu + pd * bh), s: Math.sqrt(v), bh, se, mu, s0 };
}
