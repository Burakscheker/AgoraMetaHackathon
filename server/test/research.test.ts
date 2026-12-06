import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buildMealEstimate, foodKey, unknownPicks, type MealModelOutput } from "../lib/foods/meal.ts";
import { AgentAnswerSchema, calculate, MAX_UNIT_KCAL, searchFoodTable, toResolvedFood, type AgentFood } from "../lib/foods/research.ts";

/** A bar the agent found on the web: 40 g, 496 kcal per 100 g. */
const albeni = (change: Partial<AgentFood> = {}): AgentFood => ({
  query: "Ülker Albeni",
  found: true,
  tableFoodId: null,
  name: "Ülker Albeni",
  unit: "piece",
  gramsPerUnit: 40,
  kcal: 496,
  protein: 5.1,
  carbs: 61,
  freeSugar: 47,
  fat: 25,
  satFat: 14,
  fiber: 1.4,
  salt: 0.08,
  alcohol: false,
  source: "https://www.nutrola.app/tr/albeni",
  ...change,
});

describe("calculator tool", () => {
  test("four operations, parentheses and a decimal comma", () => {
    assert.equal(calculate("198 / 40 * 100"), 495);
    assert.equal(calculate("2,5 * (3 + 1)"), 10);
    assert.equal(calculate("-3 + 5"), 2);
    assert.equal(calculate("10 - 2 - 3"), 5);
    assert.equal(calculate("100 / 4 / 5"), 5);
  });

  test("anything else is refused, never evaluated", () => {
    for (const bad of ["1 / 0", "2 +", "(1 + 2", "process.exit()", "2 ** 3", "1e9"]) {
      assert.throws(() => calculate(bad), Error, bad);
    }
  });
});

describe("food table search", () => {
  test("matches whole words from their start", () => {
    assert.ok(searchFoodTable("lentil soups").some((r) => r.id === "mercimek_corbasi"));
    // Turkish names still meet the table through its ids.
    assert.ok(searchFoodTable("mercimek çorba").some((r) => r.id === "mercimek_corbasi"));
    // "mac" sits inside "lahmacun" but starts no word of it.
    assert.ok(!searchFoodTable("Big Mac").some((r) => r.id === "lahmacun"));
    assert.deepEqual(searchFoodTable("x"), []);
  });
});

describe("agent findings", () => {
  test("a sound finding becomes a food with one unit", () => {
    const r = toResolvedFood(albeni());
    assert.ok(r);
    assert.equal(r.food.id, "web:ulker_albeni");
    assert.deepEqual(r.food.units, [["adet", 40]]);
    assert.equal(r.food.per100.kcal, 496);
    assert.equal(r.source, "nutrola.app");
  });

  test("not found, impossible or inconsistent values are dropped", () => {
    assert.equal(toResolvedFood(albeni({ found: false })), null);
    assert.equal(toResolvedFood(albeni({ kcal: 1000 })), null);
    assert.equal(toResolvedFood(albeni({ protein: -1 })), null);
    assert.equal(toResolvedFood(albeni({ freeSugar: 70 })), null, "sugar above carbs");
    assert.equal(toResolvedFood(albeni({ kcal: 150 })), null, "energy far from the macros");
    assert.equal(toResolvedFood(albeni({ gramsPerUnit: 0 })), null);
  });

  test("a multipack's weight is not one unit", () => {
    assert.ok(MAX_UNIT_KCAL < (344 * 496) / 100);
    assert.equal(toResolvedFood(albeni({ gramsPerUnit: 344 })), null);
  });

  test("a table id is kept only when the name search finds it too", () => {
    const lahmacun = toResolvedFood(albeni({ query: "Big Mac", name: "Big Mac", tableFoodId: "lahmacun", gramsPerUnit: 220, kcal: 257, protein: 12, carbs: 20, freeSugar: 3, fat: 14, satFat: 5 }));
    assert.equal(lahmacun?.food.id, "web:big_mac");
    const soup = toResolvedFood(albeni({ query: "lentil soup", tableFoodId: "mercimek_corbasi" }));
    assert.equal(soup?.food.id, "mercimek_corbasi");
    assert.equal(soup?.source, "food table");
  });

  test("alcohol skips the energy check, which it would fail", () => {
    // Raki: 251 kcal from alcohol alone, nothing from the macros.
    const raki = { query: "Yeni Rakı", name: "Yeni Rakı", unit: "shot", gramsPerUnit: 50, kcal: 251, protein: 0, carbs: 0, freeSugar: 0, fat: 0, satFat: 0, fiber: 0, salt: 0 };
    assert.equal(toResolvedFood(albeni({ ...raki, alcohol: false })), null);
    const found = toResolvedFood(albeni({ ...raki, alcohol: true }));
    assert.ok(found?.food.alcohol);
    assert.deepEqual(found.food.units, [["porsiyon", 50]], "an unknown unit becomes a portion");
  });

  test("the answer schema accepts what the agent sends", () => {
    assert.ok(AgentAnswerSchema.safeParse({ foods: [albeni()] }).success);
    assert.ok(!AgentAnswerSchema.safeParse({ foods: [{ query: "x" }] }).success);
  });
});

describe("meals with found foods", () => {
  const raw: MealModelOutput = {
    items: [
      { foodId: null, name: "Ülker Albeni", unit: "piece", amount: 2, confidence: "high" },
      { foodId: "ayran", name: "Ayran", unit: "glass", amount: 1, confidence: "high" },
      { foodId: null, name: "Mystery dessert", unit: "portion", amount: 1, confidence: "low" },
    ],
  };

  test("only foods missing from the table are looked up", () => {
    assert.deepEqual(
      unknownPicks(raw).map((p) => p.name),
      ["Ülker Albeni", "Mystery dessert"],
    );
  });

  test("a found food joins the meal with its values; the rest stays unknown", () => {
    const found = toResolvedFood(albeni());
    assert.ok(found);
    const meal = buildMealEstimate(raw, "m", "text", new Map([[foodKey("Ülker Albeni"), found]]));
    const bar = meal.items.find((i) => i.foodId === "web:ulker_albeni");
    assert.ok(bar);
    assert.equal(bar.grams, 80);
    assert.equal(bar.kcal, 397);
    assert.equal(bar.confidence, "medium", "a web value is never 'high'");
    assert.equal(meal.items.length, 2);
    assert.match(meal.note ?? "", /found online: Ülker Albeni \(nutrola\.app\)/);
    assert.match(meal.note ?? "", /Not found in the list: Mystery dessert/);
  });

  test("without findings the meal is what it was before the agent", () => {
    const meal = buildMealEstimate(raw, "m", "text");
    assert.equal(meal.items.length, 1);
    assert.match(meal.note ?? "", /Not found in the list: Ülker Albeni, Mystery dessert/);
  });
});
