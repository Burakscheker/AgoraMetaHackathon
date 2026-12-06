import "server-only";
import { recentFinding, researchFoods } from "./agent.ts";
import { shareFinding, sharedFindings } from "./cache.ts";
import { controlRunner } from "./control-agent.ts";
import { checkMeal } from "./checks.ts";
import { reviewEstimate, traceSteps } from "./control.ts";
import { lookupFoods, resolvedMap, type LookupDeps, type LookupRequest, type LookupResult } from "./lookup.ts";
import { buildMealEstimate, foodKey, unknownPicks, type EstimatedItem, type MealEstimate, type MealModelOutput, type ResolvedFood, type ToolStep } from "./meal.ts";
import type { PersonalFood } from "./personal.ts";

/**
 * The food service the routes call: lookup.ts and control.ts with the real cache, calorie agent and
 * control agent behind them.
 */

const deps: LookupDeps = {
  // This server's memory first (it also knows recent misses), then the shared cache.
  async cached(keys) {
    const out = new Map<string, ResolvedFood | null>();
    const unknown: string[] = [];
    for (const key of keys) {
      const hit = recentFinding(key);
      if (hit === undefined) unknown.push(key);
      else out.set(key, hit);
    }
    for (const [key, found] of await sharedFindings(unknown)) out.set(key, found);
    return out;
  },
  async research(requests) {
    const found = await researchFoods(requests);
    for (const [key, food] of found) shareFinding(key, food);
    return found;
  },
};

/** Where each food's values come from; see lookup.ts for the order. */
export const lookup = (requests: readonly LookupRequest[], personal: readonly PersonalFood[]): Promise<LookupResult[]> => lookupFoods(requests, { personal }, deps);

/**
 * The model's picks as a checked estimate: foods it did not take from the table are looked up, the
 * rules read every line, and the control agent looks at the ones that do not add up.
 */
export async function estimateFromPicks(raw: MealModelOutput, model: string, source: "photo" | "text", personal: readonly PersonalFood[]): Promise<MealEstimate> {
  const asked = new Set<string>();
  const requests: LookupRequest[] = [];
  for (const pick of unknownPicks(raw)) {
    const key = foodKey(pick.name);
    if (!key || asked.has(key)) continue;
    asked.add(key);
    requests.push({ name: pick.name, unit: pick.unit, amount: pick.amount });
  }
  const results = requests.length > 0 ? await lookup(requests, personal) : [];
  const estimate = buildMealEstimate(raw, model, source, resolvedMap(results));
  // Portions the person wrote are theirs: the control agent may ask about them, not change them.
  return reviewEstimate(estimate, results, personal, controlRunner(), { stated: source === "text" });
}

export interface FoodLookupAnswer {
  results: (Omit<LookupResult, "food"> & { found: boolean; item: EstimatedItem | null })[];
  tools: ToolStep[];
}

/**
 * The lookup on its own, for a part of the app that only wants a food's values (/api/food-lookup):
 * each food at the asked portion, read by the rules. The control agent is not asked: nothing is
 * being saved here, and a meal built from these lines is checked when it is.
 */
export async function lookupItems(requests: readonly LookupRequest[], personal: readonly PersonalFood[]): Promise<FoodLookupAnswer> {
  const results = await lookup(requests, personal);
  const resolved = resolvedMap(results);
  const lines = results.map((r, i) => {
    const pick = { foodId: null, name: r.query, unit: requests[i].unit ?? "portion", amount: requests[i].amount ?? 1, confidence: r.confidence };
    const [item] = r.food ? checkMeal(buildMealEstimate({ items: [pick] }, "lookup", "text", resolved).items, personal) : [];
    const { food, ...rest } = r;
    return { ...rest, found: food !== null, item: item ?? null };
  });
  return { results: lines, tools: traceSteps(results, lines.flatMap((l) => (l.item ? [l.item] : [])), null) };
}
