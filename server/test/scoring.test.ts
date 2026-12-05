import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { bmi, bodyFatPct, bodyScore, fatOutsideRange } from "../lib/scoring/body.ts";
import { EXAMPLE_CONFIG as cfg, loadScoringConfig } from "../lib/scoring/config.ts";
import { activityFraction, dayScore, nutritionFraction, sleepFraction, tobaccoDayFraction } from "../lib/scoring/day.ts";
import { labBonus, labCategory } from "../lib/scoring/lab.ts";
import { surveyScore } from "../lib/scoring/survey.ts";
import { bmr, defaultTargets } from "../lib/scoring/targets.ts";
import { tobaccoBaselinePerDay, tobaccoScore } from "../lib/scoring/tobacco.ts";
import type { BodyInput, DayContext, LabValue, NutritionTotals, SurveyFractions, TobaccoInput } from "../lib/scoring/types.ts";
import { initialScore, nextScore } from "../lib/scoring/update.ts";

const close = (actual: number, expected: number, eps = 1e-6) =>
  assert.ok(Math.abs(actual - expected) < eps, `${actual} is not close to ${expected}`);

/** The worked example from the plan: 22, male, 180 cm, 85 kg. */
const person: BodyInput = { heightCm: 180, weightKg: 85, age: 22, sex: "male" };
const never: TobaccoInput = { cigarettes: { kind: "never" }, hookahPerWeek: 0, eCigarette: false, passive: false };
const smoker = (perDay: number): TobaccoInput => ({ ...never, cigarettes: { kind: "current", perDay } });
const survey60: SurveyFractions = { activity: 0.6, sleep: 0.6, diet: 0.6, alcohol: 0.6, stress: 0.6, sugaryDrinks: 0.6 };

describe("starting score", () => {
  test("body: the worked example", () => {
    close(bmi(person), 26.234567901);
    close(bodyFatPct(person), 20.341481481);
    close(fatOutsideRange(person, cfg), 1.341481481);
    close(bodyScore(person, cfg), 279.877777778);
  });

  test("body: below the healthy range costs like above it", () => {
    const thin: BodyInput = { heightCm: 185, weightKg: 55, age: 18, sex: "male" };
    close(fatOutsideRange(thin, cfg), -0.775850986);
    close(bodyScore(thin, cfg), 288.362235208);
  });

  test("body: inside the range keeps every point", () => {
    assert.equal(bodyScore({ heightCm: 180, weightKg: 75, age: 30, sex: "male" }, cfg), 300);
    assert.equal(bodyScore({ heightCm: 165, weightKg: 60, age: 30, sex: "female" }, cfg), 300);
  });

  test("tobacco table", () => {
    const former = (yearsSinceQuit: number): TobaccoInput => ({ ...never, cigarettes: { kind: "former", yearsSinceQuit } });
    assert.equal(tobaccoScore(never, cfg), 250);
    close(tobaccoScore(former(6), cfg), 237.5);
    close(tobaccoScore(former(3), cfg), 200);
    close(tobaccoScore(former(0.5), cfg), 162.5);
    close(tobaccoScore(smoker(3), cfg), 125);
    close(tobaccoScore(smoker(10), cfg), 100);
    close(tobaccoScore(smoker(15), cfg), 62.5);
    close(tobaccoScore(smoker(25), cfg), 25);
  });

  test("tobacco: the most harmful product decides, passive smoke takes 10% more", () => {
    close(tobaccoScore({ ...never, hookahPerWeek: 3 }, cfg), 100);
    close(tobaccoScore({ ...never, eCigarette: true }, cfg), 125);
    close(tobaccoScore({ ...smoker(3), passive: true }, cfg), 112.5);
    close(tobaccoScore({ ...never, passive: true }, cfg), 225);
  });

  test("tobacco baseline counts a hookah session as 10 cigarettes", () => {
    assert.equal(tobaccoBaselinePerDay(never, cfg), 0);
    close(tobaccoBaselinePerDay({ ...smoker(10), hookahPerWeek: 7 }, cfg), 20);
  });

  test("totals: 800 for a non-smoker, 650 at ten a day", () => {
    close(surveyScore(survey60, cfg), 270);
    assert.equal(Math.round(initialScore({ body: person, tobacco: never, survey: survey60 }, cfg).total), 800);
    assert.equal(Math.round(initialScore({ body: person, tobacco: smoker(10), survey: survey60 }, cfg).total), 650);
  });

  test("lab bonus is added on top and the total never passes 1000", () => {
    const labs = { values: allNormal("2026-11-01"), today };
    close(initialScore({ body: person, tobacco: never, survey: survey60, labs }, cfg).total, 839.877777778);
    const best = { heightCm: 180, weightKg: 75, age: 30, sex: "male" } as const;
    const full: SurveyFractions = { activity: 1, sleep: 1, diet: 1, alcohol: 1, stress: 1, sugaryDrinks: 1 };
    assert.equal(initialScore({ body: best, tobacco: never, survey: full, labs }, cfg).total, 1000);
  });
});

const today = "2026-12-05";
const lab = (test: LabValue["test"], value: number, date: string, fasting = true): LabValue => ({ test, value, date, fasting });
function allNormal(date: string): LabValue[] {
  return [lab("glucose_fasting", 90, date), lab("hba1c", 5.2, date), lab("ldl", 110, date), lab("hdl", 55, date), lab("triglycerides", 120, date)];
}

describe("lab bonus", () => {
  test("categories at the guideline thresholds", () => {
    const cat = (test: LabValue["test"], value: number) => labCategory(lab(test, value, today), cfg);
    assert.equal(cat("glucose_fasting", 99), "normal");
    assert.equal(cat("glucose_fasting", 100), "borderline");
    assert.equal(cat("glucose_fasting", 126), "risk");
    assert.equal(cat("hba1c", 5.7), "borderline");
    assert.equal(cat("hba1c", 6.5), "risk");
    assert.equal(cat("ldl", 129), "normal");
    assert.equal(cat("ldl", 130), "borderline");
    assert.equal(cat("ldl", 160), "risk");
    assert.equal(cat("hdl", 40), "normal");
    assert.equal(cat("hdl", 39.9), "risk");
    assert.equal(cat("triglycerides", 150), "borderline");
    assert.equal(cat("triglycerides", 200), "risk");
  });

  test("all normal: upload 10 + 5 × 6", () => {
    const b = labBonus(allNormal("2026-11-01"), today, cfg);
    assert.deepEqual([b.total, b.upload, b.values, b.improvement], [40, 10, 30, 0]);
  });

  test("never negative: bad values still earn the upload points", () => {
    const d = "2026-11-01";
    const bad = [lab("glucose_fasting", 130, d), lab("hba1c", 7, d), lab("ldl", 170, d), lab("hdl", 35, d), lab("triglycerides", 250, d)];
    assert.equal(labBonus(bad, today, cfg).total, 10);
    assert.equal(labBonus([], today, cfg).total, 0);
  });

  test("fasting tests taken after eating are not scored", () => {
    const d = "2026-11-01";
    const b = labBonus([lab("glucose_fasting", 90, d, false), lab("triglycerides", 120, d, false), lab("hba1c", 5.2, d, false)], today, cfg);
    assert.deepEqual([b.upload, b.values], [10, 6]);
  });

  test("values older than a year stop counting", () => {
    assert.equal(labBonus(allNormal("2025-11-01"), today, cfg).total, 0);
  });

  test("meaningful improvement earns 5 each, at most 10", () => {
    const before = "2026-05-01";
    const after = "2026-11-01";
    const values = [
      lab("hba1c", 6.2, before),
      lab("ldl", 150, before),
      lab("triglycerides", 180, before),
      lab("glucose_fasting", 110, before),
      lab("hba1c", 5.6, after),
      lab("ldl", 125, after),
      lab("triglycerides", 140, after),
      lab("glucose_fasting", 95, after),
    ];
    const b = labBonus(values, today, cfg);
    assert.deepEqual([b.upload, b.values, b.improvement, b.total], [10, 24, 10, 44]);
  });

  test("no improvement when the earlier test is under 90 days old", () => {
    const b = labBonus([lab("hba1c", 6.2, "2026-09-15"), lab("hba1c", 5.6, "2026-11-01")], today, cfg);
    assert.equal(b.improvement, 0);
  });
});

describe("targets", () => {
  test("worked example: BMR, energy with a gentle deficit, water, protein", () => {
    assert.equal(bmr(person), 1870);
    const t = defaultTargets(person, cfg);
    assert.equal(t.kcal, 2437);
    assert.equal(t.waterMl, 2805);
    assert.equal(t.proteinMinG, 68);
  });

  test("more steps raise the energy target, it never drops below BMR", () => {
    assert.equal(defaultTargets(person, cfg, { avgSteps: 12000 }).kcal, 3092);
    close(bmr({ heightCm: 165, weightKg: 60, age: 30, sex: "female" }), 1320.25);
    const heavy: BodyInput = { heightCm: 160, weightKg: 140, age: 50, sex: "female" };
    assert.ok(defaultTargets(heavy, cfg, { avgSteps: 1000 }).kcal >= Math.round(bmr(heavy)));
  });
});

const targets = defaultTargets(person, cfg);
const ctx: DayContext = { currentScore: 650, targets, tobaccoBaselinePerDay: 0 };
const goodFood: NutritionTotals = { mealsLogged: 3, kcal: 2437, protein: 80, fiber: 30, sugar: 20, salt: 4, satFat: 15, fruitVegPortions: 5 };

describe("day score", () => {
  test("a perfect day is 1000", () => {
    const d = dayScore(
      {
        nutrition: goodFood,
        activity: { steps: 9000 },
        tobacco: { cigarettes: 0, hookahSessions: 0 },
        sleep: { hours: 8, bedtimeDeviationH: 0.2 },
        waterMl: 3000,
        alcohol: { drinksLast7Days: 0 },
      },
      ctx,
      cfg,
    );
    close(d.total, 1000);
  });

  test("an empty day leaves the score where it is", () => {
    const d = dayScore({}, ctx, cfg);
    close(d.total, 650);
    close(nextScore(650, d.total, cfg), 650);
  });

  test("update: +24.5 after a perfect day, −45.5 after a zero day", () => {
    close(nextScore(650, 1000, cfg), 674.5);
    close(nextScore(650, 0, cfg), 604.5);
    assert.equal(nextScore(1000, 1000, cfg), 1000);
  });

  test("nutrition needs two confirmed meals, kcal 20% over keeps 92.5%", () => {
    assert.equal(nutritionFraction({ ...goodFood, mealsLogged: 1 }, targets, cfg), null);
    close(nutritionFraction(goodFood, targets, cfg) ?? -1, 1);
    close(nutritionFraction({ ...goodFood, kcal: targets.kcal * 1.2 }, targets, cfg) ?? -1, 0.925);
  });

  test("tobacco against the person's own baseline", () => {
    assert.equal(tobaccoDayFraction({ cigarettes: 0, hookahSessions: 0 }, 10, cfg), 1);
    assert.equal(tobaccoDayFraction({ cigarettes: 5, hookahSessions: 0 }, 10, cfg), 0.5);
    assert.equal(tobaccoDayFraction({ cigarettes: 12, hookahSessions: 0 }, 10, cfg), 0);
    assert.equal(tobaccoDayFraction({ cigarettes: 1, hookahSessions: 0 }, 0, cfg), 0);
    assert.equal(tobaccoDayFraction({ cigarettes: 0, hookahSessions: 1 }, 20, cfg), 0.5);
    assert.equal(tobaccoDayFraction(undefined, 10, cfg), null);
  });

  test("sleep: duration and bedtime regularity", () => {
    close(sleepFraction({ hours: 6 }, targets, cfg) ?? -1, 0.75);
    close(sleepFraction({ hours: 10 }, targets, cfg) ?? -1, 0.75);
    close(sleepFraction({ hours: 8, bedtimeDeviationH: 1.25 }, targets, cfg) ?? -1, 0.85);
    close(sleepFraction({ hours: 8, bedtimeDeviationH: 3 }, { ...targets, sleepMode: "durationOnly" }, cfg) ?? -1, 1);
  });

  test("activity: steps or minutes, whichever is closer", () => {
    close(activityFraction({ steps: 4000 }, targets) ?? -1, 0.5);
    close(activityFraction({ steps: 4000, exerciseMinutes: 30 }, targets) ?? -1, 1);
    assert.equal(activityFraction({ steps: 10000 }, { ...targets, activityMetric: "minutes" }), null);
  });

  test("alcohol over a rolling week", () => {
    const only = (drinksLast7Days: number) => dayScore({ alcohol: { drinksLast7Days } }, { ...ctx, currentScore: 1000 }, cfg).items.alcohol;
    assert.equal(only(0), 1);
    assert.equal(only(7), 0.5);
    assert.equal(only(20), 0);
  });
});

describe("config", () => {
  test("the example is used without a secret, a broken secret fails loudly", () => {
    assert.equal(loadScoringConfig({}), cfg);
    assert.throws(() => loadScoringConfig({ SCORING_CONFIG_JSON: '{"version":"x"}' }));
    const custom = loadScoringConfig({ SCORING_CONFIG_JSON: JSON.stringify({ ...cfg, version: "secret-1" }) });
    assert.equal(custom.version, "secret-1");
  });
});
