import {
  DAY_ITEMS,
  NUTRITION_PARTS,
  type DayContext,
  type DayInput,
  type DayItem,
  type NutritionPart,
  type NutritionTotals,
  type ScoringConfig,
  type Targets,
} from "./types.ts";
import { clamp01, linearDown, ratio } from "./util.ts";

/** Closeness to the day's nutrition targets, 0–1; null with fewer confirmed meals than `minMeals`. */
export function nutritionFraction(n: NutritionTotals, t: Targets, cfg: ScoringConfig): number | null {
  const N = cfg.day.nutrition;
  if (n.mealsLogged < N.minMeals) return null;
  // Upper limits in grams: sugar 4 kcal/g, fat 9 kcal/g, measured against the energy target.
  const sugarLimit = ((t.sugarMaxPct / 100) * t.kcal) / 4;
  const satFatLimit = ((t.satFatMaxPct / 100) * t.kcal) / 9;
  const kcalOff = t.kcal > 0 ? Math.abs(n.kcal - t.kcal) / t.kcal : 0;
  const parts: Record<NutritionPart, number> = {
    kcal: linearDown(kcalOff, N.kcalFullWithin, N.kcalZeroAt),
    protein: ratio(n.protein, t.proteinMinG),
    fiber: ratio(n.fiber, t.fiberG),
    sugar: linearDown(n.sugar, sugarLimit, sugarLimit * N.zeroAtFactor.sugar),
    salt: linearDown(n.salt, t.saltMaxG, t.saltMaxG * N.zeroAtFactor.salt),
    satFat: linearDown(n.satFat, satFatLimit, satFatLimit * N.zeroAtFactor.satFat),
    fruitVeg: ratio(n.fruitVegPortions, t.fruitVegPortions),
  };
  let f = 0;
  for (const p of NUTRITION_PARTS) f += N.weights[p] * parts[p];
  return clamp01(f);
}

/** Steps or exercise minutes, whichever is closer to its target. People scored on minutes only use minutes. */
export function activityFraction(a: DayInput["activity"], t: Targets): number | null {
  if (!a) return null;
  const byMinutes = a.exerciseMinutes === undefined ? null : ratio(a.exerciseMinutes, t.exerciseMinutes);
  const bySteps = t.activityMetric === "steps" && a.steps !== undefined ? ratio(a.steps, t.steps) : null;
  if (byMinutes === null && bySteps === null) return null;
  return Math.max(byMinutes ?? 0, bySteps ?? 0);
}

/** 1 on a smoke-free day; below the person's own baseline, the share they cut; at or above it, 0. */
export function tobaccoDayFraction(tob: DayInput["tobacco"], baselinePerDay: number, cfg: ScoringConfig): number | null {
  if (!tob) return null;
  const equivalents = Math.max(0, tob.cigarettes) + Math.max(0, tob.hookahSessions) * cfg.day.tobacco.hookahSessionCigarettes;
  if (equivalents <= 0) return 1;
  if (baselinePerDay > 0 && equivalents < baselinePerDay) return 1 - equivalents / baselinePerDay;
  return 0;
}

/** Duration inside 7–9 h, blended with how close bedtime was to the usual one (night shifts: duration only). */
export function sleepFraction(s: DayInput["sleep"], t: Targets, cfg: ScoringConfig): number | null {
  if (!s) return null;
  const S = cfg.day.sleep;
  const hoursOff = s.hours < S.minH ? S.minH - s.hours : s.hours > S.maxH ? s.hours - S.maxH : 0;
  const duration = clamp01(1 - S.lossPerHour * hoursOff);
  if (t.sleepMode === "durationOnly" || s.bedtimeDeviationH === undefined) return duration;
  const regularity = linearDown(Math.abs(s.bedtimeDeviationH), S.regularityFullWithinH, S.regularityZeroAtH);
  return (1 - S.regularityWeight) * duration + S.regularityWeight * regularity;
}

export interface DayResult {
  /** 0 to `initial.max`. */
  total: number;
  /** Fraction per item; null means not logged and scored as neutral. */
  items: Record<DayItem, number | null>;
}

/**
 * Day score. An item that was not logged counts at the person's current level, so an empty day
 * leaves the score where it is: not logging neither helps nor hurts.
 */
export function dayScore(day: DayInput, ctx: DayContext, cfg: ScoringConfig): DayResult {
  const items: Record<DayItem, number | null> = {
    nutrition: day.nutrition ? nutritionFraction(day.nutrition, ctx.targets, cfg) : null,
    activity: activityFraction(day.activity, ctx.targets),
    tobacco: tobaccoDayFraction(day.tobacco, ctx.tobaccoBaselinePerDay, cfg),
    sleep: sleepFraction(day.sleep, ctx.targets, cfg),
    water: day.waterMl === undefined ? null : ratio(day.waterMl, ctx.targets.waterMl),
    alcohol: day.alcohol ? linearDown(day.alcohol.drinksLast7Days, 0, cfg.day.alcohol.zeroAtWeeklyDrinks) : null,
  };
  const neutral = clamp01(ctx.currentScore / cfg.initial.max);
  let weighted = 0;
  let weightSum = 0;
  for (const item of DAY_ITEMS) {
    const w = cfg.day.weights[item];
    weighted += w * (items[item] ?? neutral);
    weightSum += w;
  }
  return { total: weightSum > 0 ? (cfg.initial.max * weighted) / weightSum : ctx.currentScore, items };
}
