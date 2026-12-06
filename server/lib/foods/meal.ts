import { z } from "zod";
import { FOOD_BY_ID, NUTRIENTS, TURKISH_UNIT_LABELS, UNIT_PLURALS, UNITS, type Food, type Nutrient, type Nutrients, type UnitId } from "./data.ts";

export const CONFIDENCE = ["low", "medium", "high"] as const;
export type Confidence = (typeof CONFIDENCE)[number];

/** What the vision model returns: names and portions only, never nutrition values. */
export const MealModelSchema = z.object({
  items: z
    .array(
      z.object({
        foodId: z.string().nullable().describe("An id from the list, or null when the list has no match"),
        name: z.string().describe("Short English name"),
        unit: z.string().describe("One of this food's units in the list, or gram"),
        amount: z.number().describe("Number of units (e.g. 0.5, 1, 2), or grams"),
        confidence: z.enum(CONFIDENCE).describe("How sure you are of the food and the portion"),
      }),
    )
    .describe("Every food and drink seen; an empty list if there are none"),
});
export type MealModelOutput = z.infer<typeof MealModelSchema>;

export type Totals = Nutrients & { fruitVegPortions: number };

/** Where a food's values come from, in the order they are looked for (foods/lookup.ts). */
export const FOOD_SOURCES = ["personal", "table", "cache", "agent"] as const;
export type FoodSource = (typeof FOOD_SOURCES)[number];

/** What the checks (foods/checks.ts) say about a line: fine as it is, worth a look, or a question to answer. */
export type Review = "auto" | "confirm" | "ask";

/** One step behind an answer, shown in the app's "Used N tools" row. */
export interface ToolStep {
  name: string;
  detail: string;
}

/** One line of the estimate. The first five fields are the app's MealItem; the rest feed the day score. */
export interface EstimatedItem extends Totals {
  name: string;
  foodId: string;
  amount: number;
  unit: UnitId;
  grams: number;
  confidence: Confidence;
  /** Where the values come from, and that source's name ("food table", "Open Food Facts", a site). */
  source?: FoodSource;
  sourceName?: string;
  /** The name the food was looked up by, when the model did not pick it from the table. */
  query?: string;
  /** What the checks noticed; empty or absent when nothing. */
  flags?: string[];
  review?: Review;
  /** For "ask" and adjusted lines: what the person should confirm. */
  question?: string;
}

/** Response of POST /api/meal-estimate; matches the app's MealEstimate and adds `totals`. */
export interface MealEstimate {
  items: EstimatedItem[];
  totalKcal: number;
  confidence: Confidence;
  model: string;
  note?: string;
  /** Sum of the items: what the day score counts once the user confirms the meal. */
  totals: Totals;
  /** The strictest review of the items. */
  review?: Review;
  /** How the answer was reached: lookups, checks and the control agent. */
  tools?: ToolStep[];
}

const MAX_ITEMS = 12;
const FRUIT_VEG_PORTION_G = 80;
const RANK: Record<Confidence, number> = { low: 0, medium: 1, high: 2 };

const ascii = (s: string) =>
  s
    .trim()
    .toLowerCase()
    // "İ".toLowerCase() leaves a combining dot after the i.
    .replace(/̇/g, "")
    .replace(/ş/g, "s")
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/\s+/g, "_");

/** A food name as a lookup key: "Ülker Albeni" → "ulker_albeni". */
export const foodKey = (name: string) =>
  ascii(name)
    .replace(/[^a-z0-9_]/g, "")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");

/**
 * A food the model named but the table did not have, looked up by the calorie agent (foods/agent.ts):
 * a table food under another name, or one built from a label or a web source (id "web:…").
 */
export interface ResolvedFood {
  food: Food;
  /** Where the values come from: "Open Food Facts", a site's name or "food table". */
  source: string;
  /** Which step of the lookup found it; absent for the calorie agent's own findings. */
  via?: FoodSource;
  flags?: string[];
}

/**
 * Unit ids, their English labels (one and many) and the old Turkish ones, plus the usual ways a model
 * writes grams and spoons.
 */
const UNIT_ALIASES = new Map<string, UnitId>([
  ...(Object.keys(UNITS) as UnitId[]).map((id) => [id, id] as const),
  ...(Object.entries(TURKISH_UNIT_LABELS) as [UnitId, string][]).map(([id, label]) => [ascii(label), id] as const),
  ...(Object.entries(UNITS) as [UnitId, string][]).map(([id, label]) => [ascii(label), id] as const),
  ...(Object.entries(UNIT_PLURALS) as [UnitId, string][]).map(([id, label]) => [ascii(label), id] as const),
  ["gr", "gram"],
  ["grams", "gram"],
  ["ml", "gram"],
  ["serving", "porsiyon"],
  ["servings", "porsiyon"],
  ["plate", "porsiyon"],
  ["plates", "porsiyon"],
  ["tablespoon", "yemek_kasigi"],
  ["tablespoons", "yemek_kasigi"],
  ["teaspoon", "tatli_kasigi"],
  ["teaspoons", "tatli_kasigi"],
  ["mug", "bardak"],
  ["mugs", "bardak"],
  ["package", "paket"],
  ["packages", "paket"],
  ["bar", "paket"],
  ["bars", "paket"],
]);

export function toUnitId(unit: string): UnitId | undefined {
  return UNIT_ALIASES.get(ascii(unit));
}

const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

/** Amount kept inside sensible bounds: 5–1500 g, or 0.25–10 units in quarter steps. */
export function clampAmount(unit: UnitId, amount: number): number {
  if (unit === "gram") return Math.round(Math.min(1500, Math.max(5, amount)));
  return Math.round(Math.min(10, Math.max(0.25, amount)) * 4) / 4;
}

/** Nutrition of `amount` units of a food, from the table. */
export function nutritionFor(food: Food, unit: UnitId, amount: number): { grams: number } & Totals {
  const perUnit = unit === "gram" ? 1 : food.units.find(([u]) => u === unit)?.[1];
  if (perUnit === undefined) throw new Error(`${food.id} has no unit ${unit}`);
  const grams = perUnit * amount;
  const out = { grams: Math.round(grams) } as { grams: number } & Totals;
  for (const n of NUTRIENTS) out[n] = round((food.per100[n] * grams) / 100, n === "kcal" ? 0 : n === "salt" ? 2 : 1);
  out.fruitVegPortions = round((grams * food.fruitVegShare) / FRUIT_VEG_PORTION_G, 1);
  return out;
}

/** "1 bowl (250 g)", "2 slices (60 g)", "150 g": the portion part of an item's name. */
const formatAmount = (amount: number, unit: UnitId, grams: number) =>
  unit === "gram" ? `${amount} g` : `${amount} ${amount > 1 ? UNIT_PLURALS[unit] : UNITS[unit]} (${grams} g)`;

const digitsOf = (n: Nutrient | "fruitVegPortions") => (n === "kcal" ? 0 : n === "salt" ? 2 : 1);

/** Sum of the items, rounded like each of them. */
export function sumTotals(items: readonly Totals[]): Totals {
  const totals = {} as Totals;
  for (const n of [...NUTRIENTS, "fruitVegPortions"] as const) totals[n] = round(items.reduce((sum, i) => sum + i[n], 0), digitsOf(n));
  return totals;
}

/** An item at another amount of the same unit: every value is linear in the amount. */
export function rescaleItem(item: EstimatedItem, amount: number): EstimatedItem {
  const next = clampAmount(item.unit, amount);
  if (next === item.amount || !(item.amount > 0)) return item;
  const f = next / item.amount;
  const out: EstimatedItem = { ...item, amount: next, grams: Math.round(item.grams * f) };
  for (const n of [...NUTRIENTS, "fruitVegPortions"] as const) out[n] = round(item[n] * f, digitsOf(n));
  out.name = `${item.name.replace(/,\s*\d+(?:\.\d+)?\s*[^,]*$/, "")}, ${formatAmount(next, item.unit, out.grams)}`;
  return out;
}

/** Picks the table does not know: what the calorie agent is asked to look up. */
export const unknownPicks = (raw: MealModelOutput) =>
  raw.items.slice(0, MAX_ITEMS).filter((p) => !(p.foodId && FOOD_BY_ID.has(p.foodId.trim())) && p.name.trim() !== "");

/**
 * Turns the model's picks into an estimate with values from the table. Foods missing from it are
 * taken from `resolved` (the calorie agent's findings, keyed by foodKey of the name) when there.
 * `source` only words the empty-meal note.
 */
export function buildMealEstimate(
  raw: MealModelOutput,
  model: string,
  source: "photo" | "text" = "photo",
  resolved: ReadonlyMap<string, ResolvedFood> = new Map(),
): MealEstimate {
  const items: EstimatedItem[] = [];
  const unknown: string[] = [];
  const looked: string[] = [];
  let adjusted = false;

  for (const pick of raw.items.slice(0, MAX_ITEMS)) {
    let food = pick.foodId ? FOOD_BY_ID.get(pick.foodId.trim()) : undefined;
    let confidence = pick.confidence;
    let origin: Pick<EstimatedItem, "source" | "sourceName" | "query" | "flags"> = { source: "table", sourceName: "food table" };
    if (!food) {
      const found = resolved.get(foodKey(pick.name));
      if (found) {
        food = found.food;
        const online = food.id.startsWith("web:");
        const via: FoodSource = found.via ?? (online ? "agent" : "table");
        origin = { source: via, sourceName: found.source, query: pick.name.trim().slice(0, 60), ...(found.flags?.length ? { flags: [...found.flags] } : {}) };
        // A food the person saved before is theirs: no "found online" note, no lower confidence.
        if (online && via !== "personal") {
          looked.push(`${food.name} (${found.source})`);
          // A label or a web page is a step further from the plate than the table.
          if (confidence === "high") confidence = "medium";
        }
      }
    }
    if (!food) {
      const name = pick.name.trim().slice(0, 40);
      if (name) unknown.push(name);
      continue;
    }
    let unit = toUnitId(pick.unit);
    let amount = pick.amount;
    if (!unit || (unit !== "gram" && !food.units.some(([u]) => u === unit))) {
      // The amount was counted in a unit this food does not have: fall back to one default portion.
      unit = food.units[0][0];
      amount = 1;
      confidence = "low";
      adjusted = true;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      amount = unit === "gram" ? food.units[0][1] : 1;
      confidence = "low";
      adjusted = true;
    }
    const clamped = clampAmount(unit, amount);
    if (clamped !== amount) adjusted = true;
    const values = nutritionFor(food, unit, clamped);
    items.push({ name: `${food.name}, ${formatAmount(clamped, unit, values.grams)}`, foodId: food.id, amount: clamped, unit, confidence, ...values, ...origin });
  }

  const totals = sumTotals(items);

  const notes: string[] = [];
  if (items.length === 0 && unknown.length === 0)
    notes.push(source === "photo" ? "No food or drink found in the photo." : "No food or drink found in what you wrote.");
  if (looked.length > 0) notes.push(`Not in the table, found online: ${looked.join(", ")}. Check the values.`);
  if (unknown.length > 0) notes.push(`Not found in the list: ${unknown.join(", ")}. You can add them by hand.`);
  if (adjusted) notes.push("Some portions were set to the default size; check them before you confirm.");

  const lowest = items.reduce<Confidence>((low, i) => (RANK[i.confidence] < RANK[low] ? i.confidence : low), "high");
  const confidence: Confidence = items.length === 0 || unknown.length > 0 ? "low" : lowest;

  return {
    items,
    totalKcal: totals.kcal,
    confidence,
    model,
    ...(notes.length > 0 ? { note: notes.join(" ") } : {}),
    totals,
  };
}
