/**
 * Health score engine, server-side only. The weights decide how much each behaviour is worth and
 * must not reach the app bundle, so this entry point refuses to be imported from client code.
 * Tests import the modules directly instead.
 */
import "server-only";

export * from "./types.ts";
export { EXAMPLE_CONFIG, loadScoringConfig } from "./config.ts";
export { bmi, bodyFatPct, bodyFraction, bodyScore, fatOutsideRange, healthyFatRange } from "./body.ts";
export { cigaretteFraction, tobaccoBaselinePerDay, tobaccoFraction, tobaccoScore } from "./tobacco.ts";
export { surveyScore } from "./survey.ts";
export { labBonus, labCategory, type LabBonus } from "./lab.ts";
export { activityFactor, bmr, defaultTargets } from "./targets.ts";
export { activityFraction, dayScore, nutritionFraction, sleepFraction, tobaccoDayFraction, type DayResult } from "./day.ts";
export { initialScore, nextScore, type InitialInput, type InitialScore } from "./update.ts";
