import { fatOutsideRange } from "./body.ts";
import type { BodyInput, ScoringConfig, Targets } from "./types.ts";

/** Resting energy, Mifflin–St Jeor 1990: 10·kg + 6.25·cm − 5·age, +5 for men and −161 for women. */
export function bmr(b: BodyInput): number {
  return 10 * b.weightKg + 6.25 * b.heightCm - 5 * b.age + (b.sex === "male" ? 5 : -161);
}

/** Activity multiplier from average daily steps; the default when there is no step history yet. */
export function activityFactor(avgSteps: number | undefined, cfg: ScoringConfig): number {
  const bands = cfg.targets.activityFactors;
  if (avgSteps === undefined || !Number.isFinite(avgSteps)) return cfg.targets.defaultActivityFactor;
  return (bands.find((s) => avgSteps <= s.upToSteps) ?? bands[bands.length - 1]).factor;
}

/**
 * Starting daily targets. Energy is maintenance minus a gentle deficit for body fat above the
 * healthy range, never below resting energy. Personalization may later move these within bounds.
 */
export function defaultTargets(b: BodyInput, cfg: ScoringConfig, opts: { avgSteps?: number } = {}): Targets {
  const T = cfg.targets;
  const resting = bmr(b);
  const maintenance = resting * activityFactor(opts.avgSteps, cfg);
  const deficit = Math.min(T.maxDeficit, T.deficitPerFatPoint * Math.max(0, fatOutsideRange(b, cfg)));
  return {
    kcal: Math.round(Math.max(resting, maintenance - deficit)),
    proteinMinG: Math.round(T.proteinGPerKg * b.weightKg),
    fiberG: T.fiberG,
    sugarMaxPct: T.sugarMaxPct,
    satFatMaxPct: T.satFatMaxPct,
    saltMaxG: T.saltMaxG,
    fruitVegPortions: T.fruitVegPortions,
    activityMetric: "steps",
    steps: T.steps,
    exerciseMinutes: T.exerciseMinutes,
    sleepMode: "durationAndRegularity",
    waterMl: Math.round(T.waterMlPerKg * b.weightKg),
  };
}
