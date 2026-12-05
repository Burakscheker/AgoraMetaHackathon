/**
 * Types for the health score engine. The engine is pure TypeScript: no React, Firebase or network,
 * so it runs the same in route handlers and in `npm test`.
 *
 * Scale: every score is 0–1000. Fractions are 0–1 and are multiplied by a component's weight.
 */

export type Sex = "male" | "female";

export interface BodyInput {
  heightCm: number;
  weightKg: number;
  /** Years; the app is 18+. */
  age: number;
  sex: Sex;
}

export type CigaretteStatus =
  | { kind: "never" }
  | { kind: "former"; yearsSinceQuit: number }
  | { kind: "current"; perDay: number };

export interface TobaccoInput {
  cigarettes: CigaretteStatus;
  /** Hookah sessions a week; 0 if none. */
  hookahPerWeek: number;
  eCigarette: boolean;
  /** Regular second-hand smoke at home or work. */
  passive: boolean;
}

export const SURVEY_ITEMS = ["activity", "sleep", "diet", "alcohol", "stress", "sugaryDrinks"] as const;
export type SurveyItem = (typeof SURVEY_ITEMS)[number];
/**
 * Lifestyle survey result per item, 0–1. Turning answers into these fractions is the survey's job
 * and is decided together with the questions.
 */
export type SurveyFractions = Record<SurveyItem, number>;

export const LAB_TESTS = ["glucose_fasting", "hba1c", "ldl", "hdl", "triglycerides"] as const;
export type LabTest = (typeof LAB_TESTS)[number];
export type LabCategory = "normal" | "borderline" | "risk";

export interface LabValue {
  test: LabTest;
  /** Standard unit: mg/dL, and % for HbA1c. */
  value: number;
  /** Day the sample was taken, YYYY-MM-DD (not the upload day). */
  date: string;
  /** Taken on an empty stomach. Required for fasting glucose and triglycerides. */
  fasting: boolean;
}

export const DAY_ITEMS = ["nutrition", "activity", "tobacco", "sleep", "water", "alcohol"] as const;
export type DayItem = (typeof DAY_ITEMS)[number];

export const NUTRITION_PARTS = ["kcal", "protein", "fiber", "sugar", "salt", "satFat", "fruitVeg"] as const;
export type NutritionPart = (typeof NUTRITION_PARTS)[number];

/** A person's daily targets. Defaults come from `defaultTargets`; personalization may move them within bounds. */
export interface Targets {
  kcal: number;
  proteinMinG: number;
  fiberG: number;
  /** Added sugar, % of energy. */
  sugarMaxPct: number;
  /** Saturated fat, % of energy. */
  satFatMaxPct: number;
  saltMaxG: number;
  /** 80 g portions of fruit and vegetables. */
  fruitVegPortions: number;
  activityMetric: "steps" | "minutes";
  steps: number;
  exerciseMinutes: number;
  /** Night-shift workers are scored on duration only. */
  sleepMode: "durationAndRegularity" | "durationOnly";
  waterMl: number;
}

/** Day totals from confirmed meals. */
export interface NutritionTotals {
  mealsLogged: number;
  kcal: number;
  protein: number;
  fiber: number;
  /** Added (free) sugar, grams. */
  sugar: number;
  salt: number;
  satFat: number;
  fruitVegPortions: number;
}

/** One day's confirmed data. A missing field means "not logged", which is scored as neutral. */
export interface DayInput {
  nutrition?: NutritionTotals;
  activity?: { steps?: number; exerciseMinutes?: number };
  tobacco?: { cigarettes: number; hookahSessions: number };
  sleep?: { hours: number; /** Distance of last night's bedtime from the person's usual one, hours. */ bedtimeDeviationH?: number };
  waterMl?: number;
  /** Rolling total of the last 7 days including today. */
  alcohol?: { drinksLast7Days: number };
}

export interface DayContext {
  /** The person's current overall score; an item with no data is scored at this level. */
  currentScore: number;
  targets: Targets;
  /** Cigarette equivalents a day at sign-up (0 for non-smokers), the reference for "smoked less". */
  tobaccoBaselinePerDay: number;
}

export type LabThreshold =
  | { direction: "lowerIsBetter"; normalBelow: number; riskFrom: number }
  | { direction: "higherIsBetter"; riskBelow: number };

export type LabImprovement = { absoluteDrop: number } | { relativeDrop: number };

export interface ScoringConfig {
  version: string;
  initial: {
    body: number;
    tobacco: number;
    survey: Record<SurveyItem, number>;
    /** Ceiling for every score. */
    max: number;
  };
  body: {
    /** Fraction lost per percentage point of body fat outside the healthy range. */
    penaltyPerPoint: number;
    /** Healthy body-fat ranges by age band, first band with age <= maxAge wins. */
    ranges: Record<Sex, { maxAge: number; low: number; high: number }[]>;
  };
  tobacco: {
    /** Quit at least `minYears` ago; largest first. */
    former: { minYears: number; fraction: number }[];
    /** Up to `upTo` cigarettes a day; smallest first. */
    perDay: { upTo: number; fraction: number }[];
    /** Up to `upTo` hookah sessions a week; smallest first. */
    hookahPerWeek: { upTo: number; fraction: number }[];
    eCigarette: number;
    passiveMultiplier: number;
  };
  lab: {
    rulesVersion: string;
    thresholds: Record<LabTest, LabThreshold>;
    requiresFasting: LabTest[];
    points: Record<LabCategory, number>;
    upload: number;
    improvementPoints: number;
    maxImprovement: number;
    max: number;
    validityDays: number;
    minComparisonGapDays: number;
    maxComparisonAgeDays: number;
    improvement: Partial<Record<LabTest, LabImprovement>>;
  };
  targets: {
    /** Mifflin–St Jeor multiplier by average daily steps; smallest first. */
    activityFactors: { upToSteps: number; factor: number }[];
    defaultActivityFactor: number;
    /** kcal taken off maintenance per point of body fat above the healthy range. */
    deficitPerFatPoint: number;
    maxDeficit: number;
    proteinGPerKg: number;
    fiberG: number;
    sugarMaxPct: number;
    satFatMaxPct: number;
    saltMaxG: number;
    fruitVegPortions: number;
    steps: number;
    exerciseMinutes: number;
    waterMlPerKg: number;
  };
  day: {
    weights: Record<DayItem, number>;
    nutrition: {
      /** Fewer confirmed meals than this and nutrition counts as not logged. */
      minMeals: number;
      weights: Record<NutritionPart, number>;
      /** Full points within this relative distance from the kcal target, zero at `kcalZeroAt`. */
      kcalFullWithin: number;
      kcalZeroAt: number;
      /** Zero points once an upper-limit nutrient reaches this multiple of its target. */
      zeroAtFactor: { sugar: number; salt: number; satFat: number };
    };
    sleep: {
      minH: number;
      maxH: number;
      lossPerHour: number;
      regularityWeight: number;
      regularityFullWithinH: number;
      regularityZeroAtH: number;
    };
    alcohol: { zeroAtWeeklyDrinks: number };
    tobacco: { hookahSessionCigarettes: number };
  };
  update: {
    /** Weight of today in `score = (1 - alpha) * yesterday + alpha * today`. */
    alpha: number;
  };
}
