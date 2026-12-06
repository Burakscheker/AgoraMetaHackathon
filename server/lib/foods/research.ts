import { z } from "zod";
import { FOOD_BY_ID, FOODS, NUTRIENTS, UNITS, type Food, type Nutrients } from "./data.ts";
import { foodKey, toUnitId, type ResolvedFood } from "./meal.ts";

/**
 * The calorie agent's pure parts (foods/agent.ts runs the model): its food-table search, its
 * calculator, and the check every value it found must pass before it reaches a meal.
 */

/** What the agent hands back for each food it was asked about. Values are per 100 g (drinks per 100 ml). */
export const AgentFoodSchema = z.object({
  query: z.string().describe("The name you were given, unchanged"),
  found: z.boolean().describe("true if you found it in a reliable source; otherwise false and the numbers 0"),
  tableFoodId: z.string().nullable().describe("The id of the same food in the table, or null"),
  name: z.string().describe("Short English name, with the brand if it has one"),
  unit: z.string().describe("piece, pack, portion, slice, glass, can, bottle…"),
  gramsPerUnit: z.number().describe("Grams in ONE unit (ml for drinks)"),
  kcal: z.number(),
  protein: z.number(),
  carbs: z.number(),
  freeSugar: z.number().describe("Added sugar; total sugar for sweets and soft drinks, 0 for milk and fruit"),
  fat: z.number(),
  satFat: z.number(),
  fiber: z.number(),
  salt: z.number(),
  alcohol: z.boolean(),
  source: z.string().describe("Open Food Facts, the site's name, or food table"),
});
export type AgentFood = z.infer<typeof AgentFoodSchema>;

export const AgentAnswerSchema = z.object({ foods: z.array(AgentFoodSchema) });
export type AgentAnswer = z.infer<typeof AgentAnswerSchema>;

/** First letters of a word, so "potato" and "potatoes" meet. */
const stem = (word: string) => word.slice(0, Math.max(4, word.length - 2));

/**
 * Foods of the table whose name or id shares words with `query`, best first. Words match from their
 * start: anywhere inside, "Big Mac" found "Lah-mac-un".
 */
export function searchFoodTable(query: string, limit = 5) {
  const words = foodKey(query)
    .split("_")
    .filter((w) => w.length >= 3)
    .map(stem);
  if (words.length === 0) return [];
  return FOODS.map((food) => {
    const own = `${food.id}_${foodKey(food.name)}`.split("_");
    return { food, score: words.filter((w) => own.some((o) => o.startsWith(w))).length };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ food }) => ({
      id: food.id,
      name: food.name,
      units: food.units.map(([u, g]) => `${UNITS[u]}=${g}g`).join(", "),
      per100g: { kcal: food.per100.kcal, protein: food.per100.protein, carbs: food.per100.carbs, fat: food.per100.fat },
    }));
}

/** The table food called exactly `name` (its id, its name, or its name without the part in parentheses). */
export function exactTableFood(name: string): Food | undefined {
  const key = foodKey(name);
  if (!key) return undefined;
  return FOODS.find((food) => food.id === key || foodKey(food.name) === key || foodKey(food.name.replace(/\(.*?\)/g, " ")) === key);
}

/** + − × ÷ and parentheses over decimal numbers (a decimal comma is fine). Anything else throws. */
export function calculate(expression: string): number {
  if (expression.length > 200) throw new Error("Expression too long.");
  const src = expression.replace(/,/g, ".").replace(/×/g, "*").replace(/÷/g, "/");
  let i = 0;
  const peek = () => {
    while (src[i] === " ") i++;
    return src[i];
  };
  const sum = (): number => {
    let v = product();
    for (let c = peek(); c === "+" || c === "-"; c = peek()) {
      i++;
      v = c === "+" ? v + product() : v - product();
    }
    return v;
  };
  const product = (): number => {
    let v = unary();
    for (let c = peek(); c === "*" || c === "/"; c = peek()) {
      i++;
      const next = unary();
      if (c === "/" && next === 0) throw new Error("Division by zero.");
      v = c === "*" ? v * next : v / next;
    }
    return v;
  };
  const unary = (): number => {
    const c = peek();
    if (c === "-" || c === "+") {
      i++;
      return c === "-" ? -unary() : unary();
    }
    if (c === "(") {
      i++;
      const v = sum();
      if (peek() !== ")") throw new Error("Unclosed parenthesis.");
      i++;
      return v;
    }
    const m = /^\d+(?:\.\d+)?/.exec(src.slice(i));
    if (!m) throw new Error(`Unexpected character: ${src[i] ?? "end of expression"}`);
    i += m[0].length;
    return Number(m[0]);
  };
  const value = sum();
  if (peek() !== undefined) throw new Error(`Unexpected character: ${src[i]}`);
  if (!Number.isFinite(value)) throw new Error("The result is not a number.");
  return value;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** The most energy one unit of a found food may carry. */
export const MAX_UNIT_KCAL = 1500;
/** Snacks, sweets and nuts (this dense per 100 g) come in units of at most this many grams. */
const DENSE_KCAL = 350;
const MAX_DENSE_UNIT_G = 150;

/** "https://www.nutrola.com/x" → "nutrola.com"; plain names are kept, shortened. */
function shortSource(source: string): string {
  const s = source.trim();
  try {
    return new URL(s).hostname.replace(/^www\./, "");
  } catch {
    return s.slice(0, 40) || "web";
  }
}

/**
 * The agent's finding as a food a meal can use, or null when it was not found or its numbers do not
 * hold together: per 100 g within physical limits, parts inside their wholes, and energy close to what
 * the macros give (alcohol excepted).
 */
export function toResolvedFood(f: AgentFood): ResolvedFood | null {
  if (!f.found) return null;
  if (f.tableFoodId) {
    const id = f.tableFoodId.trim();
    const food = FOOD_BY_ID.get(id);
    // Only a table food the name search also finds: the model once called a Big Mac lahmacun.
    if (food && searchFoodTable(f.query, 10).some((r) => r.id === id)) return { food, source: "food table" };
  }
  const per100 = {} as Nutrients;
  for (const n of NUTRIENTS) {
    const v = f[n];
    if (!Number.isFinite(v) || v < 0) return null;
    per100[n] = n === "salt" ? Math.round(v * 100) / 100 : n === "kcal" ? Math.round(v) : round1(v);
  }
  if (per100.kcal > 900 || per100.protein + per100.carbs + per100.fat > 105) return null;
  if (per100.freeSugar > per100.carbs + 1 || per100.fiber > per100.carbs + 1 || per100.satFat > per100.fat + 0.5 || per100.salt > 30) return null;
  if (!f.alcohol) {
    // Total carbs include fiber, so this runs a little high; the margin covers it.
    const fromMacros = 4 * per100.protein + 4 * per100.carbs + 9 * per100.fat;
    if (Math.abs(fromMacros - per100.kcal) > Math.max(40, 0.35 * per100.kcal)) return null;
  }
  if (!(f.gramsPerUnit >= 1 && f.gramsPerUnit <= 2000)) return null;
  // One unit is one bar, can or plate: past these it is a multipack's or a box's weight, or a guess
  // (a model once gave a chocolate bar a 200 g "portion").
  if ((f.gramsPerUnit * per100.kcal) / 100 > MAX_UNIT_KCAL) return null;
  if (per100.kcal >= DENSE_KCAL && f.gramsPerUnit > MAX_DENSE_UNIT_G) return null;
  const unit = toUnitId(f.unit);
  const name = (f.name.trim() || f.query.trim()).slice(0, 40);
  if (!name) return null;
  const food: Food = {
    id: `web:${foodKey(name)}`,
    name,
    units: [[unit && unit !== "gram" ? unit : "porsiyon", Math.round(f.gramsPerUnit)]],
    per100,
    // Labels and menus do not give it; packaged and restaurant foods are rarely mostly fruit or vegetables.
    fruitVegShare: 0,
    ...(f.alcohol ? { alcohol: true } : {}),
  };
  return { food, source: shortSource(f.source) };
}

/**
 * A found food as a flat record: what the shared cache stores (foods/cache.ts) and what the app keeps
 * in a person's own foods and sends back (foods/personal.ts). Values are per 100 g.
 */
export const FoodRecordSchema = z.object({
  name: z.string().trim().min(1).max(60),
  /** Set when the food is one of the table's; the numbers are then not read. */
  tableFoodId: z.string().trim().min(1).max(80).nullish(),
  unit: z.string().trim().min(1).max(20),
  gramsPerUnit: z.number(),
  per100: z.object({
    kcal: z.number(),
    protein: z.number(),
    carbs: z.number(),
    freeSugar: z.number(),
    fat: z.number(),
    satFat: z.number(),
    fiber: z.number(),
    salt: z.number(),
  }),
  alcohol: z.boolean().nullish(),
  source: z.string().trim().max(60).nullish(),
});
export type FoodRecord = z.infer<typeof FoodRecordSchema>;

/** A found food as a record; table foods keep only their id. */
export function toRecord(found: ResolvedFood): FoodRecord {
  const { food } = found;
  return {
    name: food.name,
    tableFoodId: food.id.startsWith("web:") ? null : food.id,
    unit: food.units[0][0],
    gramsPerUnit: food.units[0][1],
    per100: { ...food.per100 },
    alcohol: Boolean(food.alcohol),
    source: found.source,
  };
}

/**
 * A record back as a food, through the same checks as a fresh finding: a stored or sent record is
 * not trusted more than the agent's own answer.
 */
export function fromRecord(record: FoodRecord): ResolvedFood | null {
  if (record.tableFoodId) {
    const food = FOOD_BY_ID.get(record.tableFoodId);
    return food ? { food, source: "food table" } : null;
  }
  return toResolvedFood({
    query: record.name,
    found: true,
    tableFoodId: null,
    name: record.name,
    unit: record.unit,
    gramsPerUnit: record.gramsPerUnit,
    ...record.per100,
    alcohol: Boolean(record.alcohol),
    source: record.source || "web",
  });
}
