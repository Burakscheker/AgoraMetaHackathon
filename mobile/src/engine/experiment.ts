import { labGauss, lcg } from './rng.ts';
import { avg, clamp, erf, pq, sdSample } from './stats.ts';
import type { Quantiles } from './whatif.ts';

export interface ExperimentStats {
  /** Changed minus current, mean sleep per night (hours). */
  diff: number;
  se: number;
  /** Welch 95% interval, ±2.05·se. */
  ci: [number, number];
  pooled: number;
  /** Cohen's d. */
  dz: number;
  /** Chance the change helps. */
  pHelps: number;
}

/** Two-arm n-of-1 comparison of nightly sleep, as in the lab's experiment panel. */
export function compareArms(ta: readonly number[], tb: readonly number[]): ExperimentStats {
  const diff = avg(tb) - avg(ta),
    se = Math.sqrt(sdSample(ta) ** 2 / ta.length + sdSample(tb) ** 2 / tb.length);
  const pooled = Math.sqrt((sdSample(ta) ** 2 + sdSample(tb) ** 2) / 2);
  return {
    diff,
    se,
    ci: [diff - 2.05 * se, diff + 2.05 * se],
    pooled,
    dz: diff / pooled,
    pHelps: 0.5 * (1 + erf(diff / se / Math.SQRT2)),
  };
}

/** Ten-year projection of banked sleep (days), effect × drifting adherence, quarterly points. */
export function tenYearCloud(diff: number, se: number, seed = 99, draws = 300): { years: number[]; q: Quantiles[] } {
  const r = lcg(seed),
    years = [...Array(41)].map((_, i) => i / 4),
    Q: number[][] = years.map(() => []);
  for (let m = 0; m < draws; m++) {
    const eff = diff + se * labGauss(r),
      a0 = 0.6 + 0.4 * r(),
      z = labGauss(r);
    let cum = 0;
    years.forEach((y, i) => {
      if (i) {
        const ad = clamp(a0 + z * 0.15 * Math.sqrt(y), 0, 1);
        cum += eff * ad * 365 / 4;
      }
      Q[i].push(cum / 24);
    });
  }
  return { years, q: Q.map((a): Quantiles => [pq(a, 0.1), pq(a, 0.25), pq(a, 0.5), pq(a, 0.75), pq(a, 0.9)]) };
}
