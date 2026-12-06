import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { CHECK_LIMITS, checkMeal, cleanQuestion, mealReview } from "../lib/foods/checks.ts";
import { controlMeal, controlSettings, reviewEstimate, traceSteps, type ControlRunner } from "../lib/foods/control.ts";
import { lookupFoods, resolvedMap, type LookupDeps, type LookupRequest } from "../lib/foods/lookup.ts";
import { buildMealEstimate, foodKey, rescaleItem, type EstimatedItem, type MealModelOutput, type ResolvedFood } from "../lib/foods/meal.ts";
import { parsePersonal, personalFoodFor, personalHints, usualAmountFor, type PersonalFood } from "../lib/foods/personal.ts";
import { FoodRecordSchema, fromRecord, toRecord, toResolvedFood } from "../lib/foods/research.ts";

/** A bar as the calorie agent would find it: 40 g, 496 kcal per 100 g. */
const albeniValues = { kcal: 496, protein: 5.1, carbs: 61, freeSugar: 47, fat: 25, satFat: 14, fiber: 1.4, salt: 0.08 };
const albeni = toResolvedFood({ query: "Ülker Albeni", found: true, tableFoodId: null, name: "Ülker Albeni", unit: "piece", gramsPerUnit: 40, ...albeniValues, alcohol: false, source: "Open Food Facts" }) as ResolvedFood;
const myAlbeni: PersonalFood = { name: "Ülker Albeni", aliases: ["albeni"], foodId: "web:ulker_albeni", unit: "adet", gramsPerUnit: 40, per100: albeniValues, source: "Open Food Facts" };

/** Lookup dependencies that record what was asked of them. */
function fakes(opts: { cached?: Record<string, ResolvedFood | null>; found?: Record<string, ResolvedFood> } = {}) {
  const calls = { cached: [] as string[][], research: [] as string[][] };
  const deps: LookupDeps = {
    async cached(keys) {
      calls.cached.push(keys);
      return new Map(Object.entries(opts.cached ?? {}).filter(([k]) => keys.includes(k)));
    },
    async research(requests: LookupRequest[]) {
      calls.research.push(requests.map((r) => r.name));
      return new Map(Object.entries(opts.found ?? {}));
    },
  };
  return { deps, calls };
}

const pick = (foodId: string | null, name: string, unit: string, amount: number, confidence: "low" | "medium" | "high" = "high") => ({ foodId, name, unit, amount, confidence });

describe("food lookup order", () => {
  test("the person's own food wins, and neither the cache nor the agent is asked", async () => {
    const { deps, calls } = fakes({ cached: { ulker_albeni: albeni }, found: { ulker_albeni: albeni } });
    const [r] = await lookupFoods([{ name: "Albeni" }], { personal: [myAlbeni] }, deps);
    assert.equal(r.source, "personal");
    assert.equal(r.confidence, "high");
    assert.equal(r.food?.id, "web:ulker_albeni");
    assert.deepEqual(calls, { cached: [], research: [] });
  });

  test("then the table by its exact name", async () => {
    const { deps, calls } = fakes();
    const [r] = await lookupFoods([{ name: "simit" }], {}, deps);
    assert.equal(r.source, "table");
    assert.equal(r.food?.id, "simit");
    assert.equal(r.sourceName, "food table");
    assert.deepEqual(calls, { cached: [], research: [] });
  });

  test("then the cache, and only then the agent", async () => {
    const hit = fakes({ cached: { ulker_albeni: albeni } });
    const [fromCache] = await lookupFoods([{ name: "Ülker Albeni" }], {}, hit.deps);
    assert.equal(fromCache.source, "cache");
    assert.equal(fromCache.confidence, "medium");
    assert.deepEqual(hit.calls.research, []);

    const miss = fakes({ found: { ulker_albeni: albeni } });
    const [fromAgent] = await lookupFoods([{ name: "Ülker Albeni", unit: "piece", amount: 1 }], {}, miss.deps);
    assert.equal(fromAgent.source, "agent");
    assert.deepEqual(miss.calls.research, [["Ülker Albeni"]]);
  });

  test("a recent miss is not researched again; an unknown food comes back not found", async () => {
    const recent = fakes({ cached: { mystery_stew: null } });
    const [r] = await lookupFoods([{ name: "Mystery stew" }], {}, recent.deps);
    assert.equal(r.food, null);
    assert.equal(r.source, null);
    assert.deepEqual(recent.calls.research, []);

    const never = fakes();
    const [n] = await lookupFoods([{ name: "Mystery stew" }], {}, never.deps);
    assert.equal(n.food, null);
    assert.deepEqual(never.calls.research, [["Mystery stew"]]);
  });

  test("one answer per request, the same food asked once; a failing cache or agent is a miss, not an error", async () => {
    const { deps, calls } = fakes({ found: { ulker_albeni: albeni } });
    const results = await lookupFoods([{ name: "Ülker Albeni" }, { name: "ülker albeni" }, { name: "simit" }], {}, deps);
    assert.deepEqual(results.map((r) => r.source), ["agent", "agent", "table"]);
    assert.deepEqual(calls.research, [["Ülker Albeni"]]);

    const broken: LookupDeps = { cached: () => Promise.reject(new Error("down")), research: () => Promise.reject(new Error("down")) };
    const [r] = await lookupFoods([{ name: "Ülker Albeni" }], {}, broken);
    assert.equal(r.food, null);
  });

  test("a web page is trusted less than a label", async () => {
    const web = { ...albeni, source: "nutrola.app" };
    const { deps } = fakes({ found: { ulker_albeni: web } });
    const [r] = await lookupFoods([{ name: "Ülker Albeni" }], {}, deps);
    assert.equal(r.confidence, "low");
  });

  test("saved values far from the table's are flagged", async () => {
    const { deps } = fakes();
    const mySimit: PersonalFood = { name: "Simit", unit: "adet", gramsPerUnit: 110, per100: { kcal: 120, protein: 4, carbs: 20, freeSugar: 1, fat: 2, satFat: 0.5, fiber: 1, salt: 0.5 } };
    const [r] = await lookupFoods([{ name: "simit" }], { personal: [mySimit] }, deps);
    assert.equal(r.source, "personal");
    assert.deepEqual(r.flags, ["personal_differs"]);
  });
});

describe("the person's own foods", () => {
  test("broken entries are dropped, sound ones kept, and the list is bounded by the caller's schema", () => {
    const kept = parsePersonal([myAlbeni, { name: "", unit: "adet" }, { name: "x".repeat(61), unit: "adet" }, "nonsense", null, { name: "Ayran", foodId: "ayran", unit: "bardak", usualAmount: 2 }]);
    assert.deepEqual(kept.map((p) => p.name), ["Ülker Albeni", "Ayran"]);
  });

  test("saved values pass the agent's checks before they are used", () => {
    assert.ok(personalFoodFor("albeni", [myAlbeni]));
    // 496 kcal cannot come from these macros.
    assert.equal(personalFoodFor("albeni", [{ ...myAlbeni, per100: { ...albeniValues, kcal: 50 } }]), null);
    // 5 kg "pieces" are a box, not a unit.
    assert.equal(personalFoodFor("albeni", [{ ...myAlbeni, gramsPerUnit: 1900 }]), null);
    assert.equal(personalFoodFor("albeni", [{ ...myAlbeni, per100: { ...albeniValues, fat: -3 } }]), null);
    assert.equal(personalFoodFor("something else", [myAlbeni]), null);
  });

  test("an entry without values points at its table food; usual portions are per unit", () => {
    const ayran: PersonalFood = { name: "Ayran (yogurt drink)", foodId: "ayran", unit: "bardak", usualAmount: 2 };
    assert.equal(personalFoodFor("Ayran (yogurt drink)", [ayran])?.food.id, "ayran");
    const [item] = buildMealEstimate({ items: [pick("ayran", "", "glass", 1)] }, "m").items;
    assert.equal(usualAmountFor(item, [ayran]), 2);
    assert.equal(usualAmountFor(item, [{ ...ayran, unit: "sise" }]), null);
  });

  test("the model only sees names and usual portions", () => {
    const hints = personalHints([myAlbeni, { name: "Ayran", foodId: "ayran", unit: "glass", usualAmount: 2 }]) ?? "";
    assert.match(hints, /- Ülker Albeni\n/);
    assert.match(hints, /- Ayran \(id ayran\): usually 2 glass/);
    assert.doesNotMatch(hints, /496|kcal/);
    assert.equal(personalHints([]), null);
  });

  test("a record survives the round trip to the cache and back, through the checks", () => {
    const record = FoodRecordSchema.parse(JSON.parse(JSON.stringify(toRecord(albeni))));
    assert.deepEqual(fromRecord(record)?.food, albeni.food);
    assert.equal(fromRecord({ ...record, per100: { ...record.per100, kcal: 5000 } }), null);
    const table = fromRecord({ ...record, tableFoodId: "simit" });
    assert.equal(table?.food.id, "simit");
    assert.equal(fromRecord({ ...record, tableFoodId: "no_such_food" }), null);
  });
});

const estimateOf = (items: MealModelOutput["items"], resolved?: Map<string, ResolvedFood>) => buildMealEstimate({ items }, "m", "text", resolved);

describe("tier 1: the rules", () => {
  test("a plain table meal is auto", () => {
    const items = checkMeal(estimateOf([pick("mercimek_corbasi", "", "bowl", 1), pick("ayran", "", "glass", 1)]).items);
    assert.deepEqual(items.map((i) => i.review), ["auto", "auto"]);
    assert.deepEqual(items.map((i) => i.flags), [[], []]);
    assert.equal(mealReview(items), "auto");
    assert.ok(items.every((i) => i.source === "table" && i.question === undefined));
  });

  test("a guessed portion and a food found online are marked to check", () => {
    const resolved = new Map([[foodKey("Ülker Albeni"), { ...albeni, via: "agent" as const }]]);
    const items = checkMeal(estimateOf([pick("ayran", "", "glass", 1, "low"), pick(null, "Ülker Albeni", "piece", 1)], resolved).items);
    assert.deepEqual(items[0].flags, ["low_confidence"]);
    assert.deepEqual(items[1].flags, ["found_online"]);
    assert.equal(items[1].source, "agent");
    assert.equal(items[1].query, "Ülker Albeni");
    assert.deepEqual(items.map((i) => i.review), ["confirm", "confirm"]);
    assert.equal(mealReview(items), "confirm");
  });

  test("the person's own saved food is not 'found online'", () => {
    const resolved = new Map([[foodKey("Ülker Albeni"), { ...albeni, via: "personal" as const }]]);
    const estimate = estimateOf([pick(null, "Ülker Albeni", "piece", 1)], resolved);
    assert.equal(estimate.note, undefined);
    assert.equal(estimate.items[0].confidence, "high");
    assert.equal(checkMeal(estimate.items)[0].review, "auto");
  });

  test("the same food twice in one meal is asked about once", () => {
    const items = checkMeal(estimateOf([pick("ayran", "", "glass", 1), pick("ayran", "", "glass", 1)]).items);
    assert.deepEqual(items.map((i) => i.review), ["auto", "ask"]);
    assert.ok(items[1].flags?.includes("duplicate"));
    assert.match(items[1].question ?? "", /twice/);
  });

  test("a line over the limit is asked about, with a question that fits", () => {
    const [item] = checkMeal(estimateOf([pick("lahmacun", "", "piece", 10)]).items);
    assert.ok(item.kcal > CHECK_LIMITS.itemKcal);
    assert.equal(item.review, "ask");
    assert.ok(item.flags?.includes("large_item"));
    assert.match(item.question ?? "", /kcal\. Is the portion right\?$/);
    assert.ok((item.question ?? "").length <= 120);
  });

  test("a meal over the limit is asked about on its largest line", () => {
    const items = checkMeal(estimateOf([pick("lahmacun", "", "piece", 4), pick("baklava", "", "slice", 6), pick("pilav", "", "portion", 3), pick("ayran", "", "glass", 2)]).items);
    const total = items.reduce((s, i) => s + i.kcal, 0);
    assert.ok(total > CHECK_LIMITS.mealKcal, `the meal is ${total} kcal`);
    const flagged = items.filter((i) => i.flags?.includes("large_meal"));
    assert.equal(flagged.length, 1);
    assert.equal(flagged[0].kcal, Math.max(...items.map((i) => i.kcal)));
    assert.equal(mealReview(items), "ask");
  });

  test("a portion far from the usual one is asked about, in either direction", () => {
    const usual: PersonalFood[] = [{ name: "Ayran", foodId: "ayran", unit: "bardak", usualAmount: 1 }];
    const [many] = checkMeal(estimateOf([pick("ayran", "", "glass", 3)]).items, usual);
    assert.equal(many.review, "ask");
    assert.match(many.question ?? "", /^You usually have 1 of Ayran; this says 3\./);
    const [same] = checkMeal(estimateOf([pick("ayran", "", "glass", 2)]).items, usual);
    assert.equal(same.review, "auto");
    const [few] = checkMeal(estimateOf([pick("ayran", "", "glass", 0.25)]).items, usual);
    assert.equal(few.review, "ask");
  });

  test("a question is one plain line of at most 120 characters", () => {
    assert.equal(cleanQuestion("  Was that\none portion?  "), "Was that one portion?");
    assert.equal(cleanQuestion("See https://evil.example/x for <b>details</b> `rm`"), "See for b details /b rm");
    assert.equal(cleanQuestion("x".repeat(300))?.length, 120);
    assert.equal(cleanQuestion("ok"), null);
    assert.equal(cleanQuestion(42), null);
  });
});

describe("tier 2: the control agent", () => {
  const big = () => checkMeal(estimateOf([pick("lahmacun", "", "piece", 10), pick("ayran", "", "glass", 1)]).items);

  test("it is not called when no line is 'ask'", async () => {
    let called = 0;
    const run: ControlRunner = async () => (called++, []);
    const calm = checkMeal(estimateOf([pick("ayran", "", "glass", 1, "low")]).items);
    const { items, outcome } = await controlMeal(calm, [], run);
    assert.equal(called, 0);
    assert.deepEqual(outcome, { state: "not_needed" });
    assert.deepEqual(items, calm);
  });

  test("it sees only the flagged lines, once", async () => {
    const seen: number[][] = [];
    const run: ControlRunner = async (input) => (seen.push(input.lines.map((l) => l.index)), [{ index: 0, verdict: "ok" }]);
    const { items, outcome } = await controlMeal(big(), [], run);
    assert.deepEqual(seen, [[0]]);
    assert.equal(items[0].review, "auto");
    assert.equal(items[0].question, undefined);
    assert.deepEqual(outcome, { state: "done", ok: 1, adjusted: 0, asked: 0 });
  });

  test("an adjusted portion rescales the line and asks for a look", async () => {
    const before = big();
    const { items, outcome } = await controlMeal(before, [], async () => [{ index: 0, verdict: "adjust", amount: 2 }]);
    assert.equal(items[0].amount, 2);
    assert.equal(items[0].kcal, Math.round(before[0].kcal / 5));
    assert.match(items[0].name, /, 2 pieces \(\d+ g\)$/);
    assert.equal(items[0].review, "confirm");
    assert.ok(items[0].flags?.includes("adjusted"));
    assert.equal(items[0].question, "Portion changed from 10 to 2. Check it before you save.");
    assert.deepEqual(outcome, { state: "done", ok: 0, adjusted: 1, asked: 0 });
    // Only the flagged line changed.
    assert.deepEqual(items[1], before[1]);
  });

  test("a portion the person wrote is asked about, never changed", async () => {
    const before = big();
    let seen: boolean | null = null;
    const { items, outcome } = await controlMeal(
      before,
      [],
      async (input) => {
        seen = input.stated;
        return [{ index: 0, verdict: "adjust", amount: 2 }];
      },
      { stated: true },
    );
    assert.equal(seen, true);
    assert.equal(items[0].amount, 10);
    assert.equal(items[0].kcal, before[0].kcal);
    assert.equal(items[0].review, "ask");
    assert.equal(items[0].flags?.includes("adjusted"), false);
    assert.equal(items[0].question, "Did you have 10 of Lahmacun, or 2?");
    assert.deepEqual(outcome, { state: "done", ok: 0, adjusted: 0, asked: 1 });
  });

  test("its question replaces the rules' one only when it is fit to show", async () => {
    const before = big();
    const asked = await controlMeal(before, [], async () => [{ index: 0, verdict: "ask", question: "Was that 10 lahmacun for the table, or just yours?" }]);
    assert.equal(asked.items[0].question, "Was that 10 lahmacun for the table, or just yours?");
    assert.equal(asked.items[0].review, "ask");
    const empty = await controlMeal(before, [], async () => [{ index: 0, verdict: "ask", question: "?" }]);
    assert.equal(empty.items[0].question, before[0].question);
    // An amount that changes nothing, a verdict for another line, or none at all: the rules' question stands.
    for (const verdicts of [[{ index: 0, verdict: "adjust" as const, amount: 10 }], [{ index: 0, verdict: "adjust" as const, amount: -1 }], [{ index: 1, verdict: "ok" as const }], []]) {
      const kept = await controlMeal(before, [], async () => verdicts);
      assert.equal(kept.items[0].review, "ask");
      assert.equal(kept.items[0].question, before[0].question);
      assert.equal(kept.items[1].review, "auto");
    }
  });

  test("off, slow or failing: the meal still comes back with the rules' questions", async () => {
    const before = big();
    assert.deepEqual((await controlMeal(before, [], null)).outcome, { state: "off" });
    for (const run of [async () => null, () => Promise.reject(new Error("timeout"))] as ControlRunner[]) {
      const { items, outcome } = await controlMeal(before, [], run);
      assert.deepEqual(outcome, { state: "failed" });
      assert.deepEqual(items, before);
    }
  });

  test("settings: on by default, CONTROL_AGENT=off turns it off, its own key is used when set", () => {
    assert.deepEqual(controlSettings({}), { enabled: true, maxSteps: 3, budgetMs: 8000 });
    assert.equal(controlSettings({ CONTROL_AGENT: " OFF " }).enabled, false);
    assert.equal(controlSettings({ CONTROL_AGENT_API_KEY: " gsk_control " }).apiKey, "gsk_control");
    assert.equal("apiKey" in controlSettings({ CONTROL_AGENT_API_KEY: "  " }), false);
  });

  test("both tiers together: totals follow the adjusted portion", async () => {
    const estimate = estimateOf([pick("lahmacun", "", "piece", 10), pick("ayran", "", "glass", 1)]);
    const reviewed = await reviewEstimate(estimate, [], [], async () => [{ index: 0, verdict: "adjust", amount: 2 }]);
    assert.equal(reviewed.totalKcal, reviewed.items[0].kcal + reviewed.items[1].kcal);
    assert.equal(reviewed.totals.kcal, reviewed.totalKcal);
    assert.ok(reviewed.totalKcal < estimate.totalKcal);
    assert.equal(reviewed.review, "confirm");
    assert.deepEqual(reviewed.tools, [
      { name: "check_meal", detail: "1 auto, 1 to check" },
      { name: "control_agent", detail: "1 portion adjusted" },
    ]);
  });
});

describe("portion and trace helpers", () => {
  test("rescaleItem keeps values linear and stays inside the bounds", () => {
    const [item] = estimateOf([pick("ayran", "", "glass", 2)]).items;
    const half = rescaleItem(item, 1);
    assert.equal(half.kcal, Math.round(item.kcal / 2));
    assert.equal(half.grams, item.grams / 2);
    assert.match(half.name, /, 1 glass \(\d+ g\)$/);
    assert.equal(rescaleItem(item, 500).amount, 10);
    assert.equal(rescaleItem(item, 2), item);
  });

  test("the trace names where each food came from, in at most 8 short steps, without the person's text", async () => {
    const { deps } = fakes({ cached: { protein_bar: albeni }, found: { ulker_albeni: { ...albeni, source: "nutrola.app" } } });
    const results = await lookupFoods([{ name: "Albeni" }, { name: "simit" }, { name: "Protein bar" }, { name: "Ülker Albeni" }, { name: "Mystery stew" }], { personal: [{ ...myAlbeni, name: "Albeni", aliases: [] }] }, deps);
    const items: EstimatedItem[] = checkMeal(estimateOf([pick("ayran", "", "glass", 1)]).items);
    const steps = traceSteps(results, items, { state: "failed" });
    assert.deepEqual(steps.map((s) => s.detail), [
      "Albeni: your foods",
      "simit: food table",
      "Protein bar: shared cache (Open Food Facts)",
      "Ülker Albeni: calorie agent (nutrola.app)",
      "Mystery stew: not found",
      "1 auto",
      "no answer in time, the rules' questions stand",
    ]);
    const many = traceSteps(Array.from({ length: 12 }, () => results[1]), items, { state: "off" });
    assert.ok(many.length <= 8);
    const long = traceSteps([{ ...results[4], query: "y".repeat(60) }], [], null);
    assert.ok(long[0].detail.length <= 80);
    assert.deepEqual(resolvedMap(results).get("mystery_stew"), undefined);
  });
});
