import type { ScoringConfig } from "./types.ts";

/**
 * Example weights and thresholds. The public repository carries only this example: the real values
 * live in the SCORING_CONFIG_JSON environment variable on the server, so users cannot read them.
 *
 * Values marked "proposal" were not settled by the team yet and are easy to change here.
 */
export const EXAMPLE_CONFIG: ScoringConfig = {
  version: "example-2026-12",
  initial: {
    body: 300,
    tobacco: 250,
    // Proposal: the survey's split of 450 points.
    survey: { activity: 100, sleep: 90, diet: 90, alcohol: 60, stress: 60, sugaryDrinks: 50 },
    max: 1000,
  },
  body: {
    // 15 of 300 points per percentage point of fat outside the range.
    penaltyPerPoint: 0.05,
    // Healthy body-fat ranges, Gallagher et al., Am J Clin Nutr 2000.
    ranges: {
      female: [
        { maxAge: 39, low: 21, high: 32 },
        { maxAge: 59, low: 23, high: 33 },
        { maxAge: 200, low: 24, high: 35 },
      ],
      male: [
        { maxAge: 39, low: 8, high: 19 },
        { maxAge: 59, low: 11, high: 21 },
        { maxAge: 200, low: 13, high: 24 },
      ],
    },
  },
  tobacco: {
    former: [
      { minYears: 5, fraction: 0.95 },
      { minYears: 1, fraction: 0.8 },
      { minYears: 0, fraction: 0.65 },
    ],
    perDay: [
      { upTo: 5, fraction: 0.5 },
      { upTo: 10, fraction: 0.4 },
      { upTo: 20, fraction: 0.25 },
      { upTo: 9999, fraction: 0.1 },
    ],
    // Proposal: hookah sessions a week.
    hookahPerWeek: [
      { upTo: 2, fraction: 0.5 },
      { upTo: 5, fraction: 0.4 },
      { upTo: 9999, fraction: 0.25 },
    ],
    // Proposal: close to the "1–5 a day" step.
    eCigarette: 0.5,
    // Proposal: 10% off for regular second-hand smoke.
    passiveMultiplier: 0.9,
  },
  lab: {
    rulesVersion: "ADA + NCEP ATP III, 2026-12",
    thresholds: {
      glucose_fasting: { direction: "lowerIsBetter", normalBelow: 100, riskFrom: 126 },
      hba1c: { direction: "lowerIsBetter", normalBelow: 5.7, riskFrom: 6.5 },
      ldl: { direction: "lowerIsBetter", normalBelow: 130, riskFrom: 160 },
      hdl: { direction: "higherIsBetter", riskBelow: 40 },
      triglycerides: { direction: "lowerIsBetter", normalBelow: 150, riskFrom: 200 },
    },
    requiresFasting: ["glucose_fasting", "triglycerides"],
    points: { normal: 6, borderline: 3, risk: 0 },
    upload: 10,
    improvementPoints: 5,
    maxImprovement: 10,
    max: 50,
    validityDays: 365,
    minComparisonGapDays: 90,
    maxComparisonAgeDays: 730,
    // Proposal: what counts as a meaningful improvement on the next test.
    improvement: {
      hba1c: { absoluteDrop: 0.5 },
      ldl: { relativeDrop: 0.1 },
      triglycerides: { relativeDrop: 0.15 },
      glucose_fasting: { absoluteDrop: 10 },
    },
  },
  targets: {
    activityFactors: [
      { upToSteps: 4999, factor: 1.2 },
      { upToSteps: 7499, factor: 1.375 },
      { upToSteps: 9999, factor: 1.55 },
      { upToSteps: Number.MAX_SAFE_INTEGER, factor: 1.725 },
    ],
    defaultActivityFactor: 1.375,
    // Proposal: gentle deficit, never more than 500 kcal, never below BMR.
    deficitPerFatPoint: 100,
    maxDeficit: 500,
    proteinGPerKg: 0.8,
    fiberG: 25,
    sugarMaxPct: 10,
    satFatMaxPct: 10,
    saltMaxG: 5,
    fruitVegPortions: 5,
    // Proposal: default activity targets before personalization.
    steps: 8000,
    exerciseMinutes: 30,
    waterMlPerKg: 33,
  },
  day: {
    weights: { nutrition: 250, activity: 250, tobacco: 200, sleep: 200, water: 50, alcohol: 50 },
    nutrition: {
      minMeals: 2,
      // Proposal: how the 250 nutrition points are shared.
      weights: { kcal: 0.3, protein: 0.15, fiber: 0.1, sugar: 0.15, salt: 0.1, satFat: 0.1, fruitVeg: 0.1 },
      kcalFullWithin: 0.1,
      kcalZeroAt: 0.5,
      zeroAtFactor: { sugar: 2.5, salt: 2, satFat: 2 },
    },
    // Proposal: 25% off per hour outside 7–9 h; bedtime within 30 min of usual is fully regular.
    sleep: { minH: 7, maxH: 9, lossPerHour: 0.25, regularityWeight: 0.3, regularityFullWithinH: 0.5, regularityZeroAtH: 2 },
    // Proposal: 14 standard drinks in 7 days gives zero.
    alcohol: { zeroAtWeeklyDrinks: 14 },
    // Proposal: one hookah session counted as 10 cigarettes in the daily tobacco item.
    tobacco: { hookahSessionCigarettes: 10 },
  },
  update: { alpha: 0.07 },
};

/**
 * The active configuration: SCORING_CONFIG_JSON when set (the secret, real values), the example otherwise.
 * A malformed secret fails loudly instead of silently falling back.
 */
export function loadScoringConfig(env: Record<string, string | undefined> = process.env): ScoringConfig {
  const raw = env.SCORING_CONFIG_JSON?.trim();
  if (!raw) return EXAMPLE_CONFIG;
  const parsed = JSON.parse(raw) as ScoringConfig;
  if (typeof parsed?.version !== "string" || typeof parsed.update?.alpha !== "number") {
    throw new Error("SCORING_CONFIG_JSON is not a complete scoring configuration.");
  }
  return parsed;
}
