import type { Food } from "./data.ts";
import { foodKey, type Confidence, type FoodSource, type ResolvedFood } from "./meal.ts";
import { personalFoodFor, type PersonalFood } from "./personal.ts";
import { exactTableFood } from "./research.ts";

/**
 * One door for "what are this food's values?". Every part of the app that needs a food the meal
 * model did not pick from the table asks here (the photo estimate, the typed meal, /api/food-lookup),
 * and the answer says where it came from. Looked for in this order, stopping at the first hit:
 *   1. the person's own foods (personal.ts);
 *   2. the food table, by its exact name;
 *   3. findings already checked: this server's memory, then the shared cache (cache.ts);
 *   4. the calorie agent (agent.ts), for at most a few foods a request.
 * This file is pure: the cache and the agent come in as `deps`, so the order can be tested without a
 * model or a database (service.ts wires the real ones).
 */

export interface LookupRequest {
  name: string;
  /** The portion as the meal has it; the agent uses it to tell one unit from a multipack. */
  unit?: string;
  amount?: number;
}

export interface LookupResult {
  /** The name as asked. */
  query: string;
  food: Food | null;
  /** Which step found it; null when none did. */
  source: FoodSource | null;
  /** The source's own name: "food table", "Open Food Facts", a site. */
  sourceName: string | null;
  confidence: Confidence;
  flags: string[];
}

export interface LookupDeps {
  /** Checked findings by foodKey: a food, or null for a recent miss (not asked again for a while). */
  cached(keys: string[]): Promise<Map<string, ResolvedFood | null>>;
  /** The calorie agent. Answers by foodKey; a food it did not find is simply absent. */
  research(requests: LookupRequest[]): Promise<Map<string, ResolvedFood>>;
}

/** A person's saved values this far from the table's (share of the table's kcal) are flagged. */
export const PERSONAL_VS_TABLE = 0.5;

/**
 * How far the values are from a measured plate: the table and the person's own foods are the
 * reference; a product label (Open Food Facts) or a table food under another name is one step away;
 * a web page is two.
 */
export function confidenceOf(source: FoodSource, sourceName: string): Confidence {
  if (source === "personal" || source === "table") return "high";
  return sourceName === "Open Food Facts" || sourceName === "food table" ? "medium" : "low";
}

const result = (query: string, found: ResolvedFood, source: FoodSource, flags: string[] = []): LookupResult => ({
  query,
  food: found.food,
  source,
  sourceName: found.source,
  confidence: confidenceOf(source, found.source),
  flags,
});

const miss = (query: string): LookupResult => ({ query, food: null, source: null, sourceName: null, confidence: "low", flags: [] });

export async function lookupFoods(requests: readonly LookupRequest[], ctx: { personal?: readonly PersonalFood[] }, deps: LookupDeps): Promise<LookupResult[]> {
  const personal = ctx.personal ?? [];
  const byKey = new Map<string, LookupResult>();
  const open = new Map<string, LookupRequest>();

  for (const request of requests) {
    const query = request.name.trim().slice(0, 60);
    const key = foodKey(query);
    if (!key || byKey.has(key) || open.has(key)) continue;
    const table = exactTableFood(query);
    const own = personalFoodFor(query, personal);
    if (own) {
      const differs = table && table.per100.kcal > 0 && Math.abs(own.food.per100.kcal - table.per100.kcal) > PERSONAL_VS_TABLE * table.per100.kcal;
      byKey.set(key, result(query, own, "personal", differs ? ["personal_differs"] : []));
    } else if (table) {
      byKey.set(key, result(query, { food: table, source: "food table" }, "table"));
    } else {
      open.set(key, { ...request, name: query });
    }
  }

  if (open.size > 0) {
    const known = await deps.cached([...open.keys()]).catch(() => new Map<string, ResolvedFood | null>());
    const todo: LookupRequest[] = [];
    for (const [key, request] of open) {
      const hit = known.get(key);
      if (hit) byKey.set(key, result(request.name, hit, "cache"));
      // A recent miss stays a miss: the agent is not sent after the same unknown food on every photo.
      else if (hit === null) byKey.set(key, miss(request.name));
      else todo.push(request);
    }
    if (todo.length > 0) {
      const found = await deps.research(todo).catch(() => new Map<string, ResolvedFood>());
      for (const request of todo) {
        const key = foodKey(request.name);
        const hit = found.get(key);
        byKey.set(key, hit ? result(request.name, hit, "agent") : miss(request.name));
      }
    }
  }

  return requests.map((request) => byKey.get(foodKey(request.name)) ?? miss(request.name.trim().slice(0, 60)));
}

/** The results as buildMealEstimate takes them: found foods by foodKey of the asked name. */
export function resolvedMap(results: readonly LookupResult[]): Map<string, ResolvedFood> {
  const out = new Map<string, ResolvedFood>();
  for (const r of results) {
    if (r.food && r.source && r.sourceName) out.set(foodKey(r.query), { food: r.food, source: r.sourceName, via: r.source, ...(r.flags.length ? { flags: r.flags } : {}) });
  }
  return out;
}
