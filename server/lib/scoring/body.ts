import type { BodyInput, ScoringConfig } from "./types.ts";
import { clamp01 } from "./util.ts";

/** Body-mass index, kg/m². */
export function bmi(b: BodyInput): number {
  const m = b.heightCm / 100;
  return b.weightKg / (m * m);
}

/**
 * Estimated body fat %, Deurenberg et al. 1991: 1.2·BMI + 0.23·age − 10.8·sex − 5.4 (male = 1).
 * It only sees height and weight, so it overestimates fat in very muscular people.
 */
export function bodyFatPct(b: BodyInput): number {
  return 1.2 * bmi(b) + 0.23 * b.age - 10.8 * (b.sex === "male" ? 1 : 0) - 5.4;
}

/** Healthy body-fat range for the person's sex and age band. */
export function healthyFatRange(b: BodyInput, cfg: ScoringConfig): { low: number; high: number } {
  const bands = cfg.body.ranges[b.sex];
  const band = bands.find((r) => b.age <= r.maxAge) ?? bands[bands.length - 1];
  return { low: band.low, high: band.high };
}

/** Percentage points of body fat above (positive) or below (negative) the healthy range, 0 inside it. */
export function fatOutsideRange(b: BodyInput, cfg: ScoringConfig): number {
  const fat = bodyFatPct(b);
  const { low, high } = healthyFatRange(b, cfg);
  if (fat > high) return fat - high;
  if (fat < low) return fat - low;
  return 0;
}

/** Share of the body points kept. Below the range costs as much as above it: being too thin is not rewarded. */
export function bodyFraction(b: BodyInput, cfg: ScoringConfig): number {
  return clamp01(1 - cfg.body.penaltyPerPoint * Math.abs(fatOutsideRange(b, cfg)));
}

export function bodyScore(b: BodyInput, cfg: ScoringConfig): number {
  return cfg.initial.body * bodyFraction(b, cfg);
}
