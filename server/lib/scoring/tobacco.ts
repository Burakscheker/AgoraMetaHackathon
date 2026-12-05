import type { ScoringConfig, TobaccoInput } from "./types.ts";
import { clamp01 } from "./util.ts";

/** Fraction of the first step whose `upTo` covers `n`; the last step catches everything above. */
function stepFor(steps: { upTo: number; fraction: number }[], n: number): number {
  for (const s of steps) if (n <= s.upTo) return s.fraction;
  return steps[steps.length - 1]?.fraction ?? 0;
}

export function cigaretteFraction(t: TobaccoInput, cfg: ScoringConfig): number {
  const c = t.cigarettes;
  switch (c.kind) {
    case "never":
      return 1;
    case "former": {
      const steps = cfg.tobacco.former;
      return (steps.find((s) => c.yearsSinceQuit >= s.minYears) ?? steps[steps.length - 1]).fraction;
    }
    case "current":
      return stepFor(cfg.tobacco.perDay, Math.max(0, c.perDay));
  }
}

/**
 * Share of the tobacco points kept. Several products: the most harmful one decides.
 * Regular second-hand smoke takes a further share off.
 */
export function tobaccoFraction(t: TobaccoInput, cfg: ScoringConfig): number {
  const parts = [cigaretteFraction(t, cfg)];
  if (t.hookahPerWeek > 0) parts.push(stepFor(cfg.tobacco.hookahPerWeek, t.hookahPerWeek));
  if (t.eCigarette) parts.push(cfg.tobacco.eCigarette);
  const worst = Math.min(...parts);
  return clamp01(t.passive ? worst * cfg.tobacco.passiveMultiplier : worst);
}

export function tobaccoScore(t: TobaccoInput, cfg: ScoringConfig): number {
  return cfg.initial.tobacco * tobaccoFraction(t, cfg);
}

/** Cigarette equivalents a day at sign-up: the reference the daily tobacco item measures "less" against. */
export function tobaccoBaselinePerDay(t: TobaccoInput, cfg: ScoringConfig): number {
  const cigarettes = t.cigarettes.kind === "current" ? Math.max(0, t.cigarettes.perDay) : 0;
  return cigarettes + (Math.max(0, t.hookahPerWeek) * cfg.day.tobacco.hookahSessionCigarettes) / 7;
}
