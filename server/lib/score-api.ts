import { z } from "zod";
import { SURVEY_ITEMS, type SurveyFractions } from "@/lib/scoring";

/** Request shapes for /api/score/*. The weights stay on the server; the app only sends inputs. */

export const BodySchema = z.object({
  heightCm: z.number().min(120).max(230),
  weightKg: z.number().min(35).max(250),
  age: z.number().int().min(18).max(100),
  sex: z.enum(["male", "female"]),
});

export const TobaccoSchema = z.object({
  cigarettes: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("never") }),
    z.object({ kind: z.literal("former"), yearsSinceQuit: z.number().min(0).max(80) }),
    z.object({ kind: z.literal("current"), perDay: z.number().min(0).max(80) }),
  ]),
  hookahPerWeek: z.number().min(0).max(30),
  eCigarette: z.boolean(),
  passive: z.boolean(),
});

/**
 * The lifestyle survey: one answer per item, 0 (worst) to 4 (best). The app shows the questions;
 * the fraction for the engine is answer / 4.
 */
export const SurveyAnswersSchema = z.object(
  Object.fromEntries(SURVEY_ITEMS.map((k) => [k, z.number().int().min(0).max(4)])) as Record<(typeof SURVEY_ITEMS)[number], z.ZodNumber>,
);

export function surveyFractions(a: z.infer<typeof SurveyAnswersSchema>): SurveyFractions {
  return Object.fromEntries(SURVEY_ITEMS.map((k) => [k, a[k] / 4])) as SurveyFractions;
}

export const DayInputSchema = z.object({
  nutrition: z
    .object({
      mealsLogged: z.number().int().min(0).max(20),
      kcal: z.number().min(0).max(20000),
      protein: z.number().min(0).max(1000),
      fiber: z.number().min(0).max(500),
      sugar: z.number().min(0).max(1000),
      salt: z.number().min(0).max(200),
      satFat: z.number().min(0).max(500),
      fruitVegPortions: z.number().min(0).max(50),
    })
    .optional(),
  activity: z.object({ steps: z.number().min(0).max(100_000).optional(), exerciseMinutes: z.number().min(0).max(900).optional() }).optional(),
  tobacco: z.object({ cigarettes: z.number().min(0).max(100), hookahSessions: z.number().min(0).max(20) }).optional(),
  sleep: z.object({ hours: z.number().min(0).max(20), bedtimeDeviationH: z.number().min(0).max(12).optional() }).optional(),
  waterMl: z.number().min(0).max(10_000).optional(),
  alcohol: z.object({ drinksLast7Days: z.number().min(0).max(200) }).optional(),
});
