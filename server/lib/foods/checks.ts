import { sumTotals, type EstimatedItem, type Review } from "./meal.ts";
import { usualAmountFor, type PersonalFood } from "./personal.ts";

/**
 * The first tier of the write gate: rules every line of a meal passes before the person is asked to
 * confirm it. They cost nothing and never call a model. A line comes out as
 *   auto     nothing noticed;
 *   confirm  worth a look (a guessed portion, values found online);
 *   ask      something does not add up, so a question goes with it. Only these lines reach the second
 *            tier, the control agent (control.ts).
 * The values of a single found food are checked earlier, when it is found (research.ts toResolvedFood).
 */

/** Every threshold of the rules, in one place. */
export const CHECK_LIMITS = {
  /** One line above this many kcal is asked about. */
  itemKcal: 1200,
  /** A meal above this many kcal is asked about, on its largest line. */
  mealKcal: 2500,
  /** A portion this many times the person's usual one, or that small a share of it, is asked about. */
  usualFactor: 2,
} as const;

export const FLAGS = ["low_confidence", "found_online", "large_item", "large_meal", "unusual_amount", "personal_differs", "adjusted", "duplicate"] as const;
export type Flag = (typeof FLAGS)[number];

/** Flags that need an answer; the others only mark the line. */
const ASKS: readonly string[] = ["large_item", "large_meal", "unusual_amount", "personal_differs", "duplicate"];

const MAX_QUESTION = 120;

/** "Lahmacun, 2 pieces (240 g)" → "Lahmacun". */
export const baseName = (item: Pick<EstimatedItem, "name">) => item.name.replace(/,\s*\d+(?:\.\d+)?\s*[^,]*$/, "").replace(/\s*\(.*?\)\s*/g, " ").trim().slice(0, 40);

/** A question as it may be shown: one line, plain text, at most 120 characters; null when nothing is left. */
export function cleanQuestion(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const line = text
    .replace(/[\u0000-\u001f\u007f<>{}`]/g, " ")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (line.length < 8) return null;
  return line.length > MAX_QUESTION ? `${line.slice(0, MAX_QUESTION - 1).trimEnd()}…` : line;
}

/** The rules' own question for a flagged line: what is asked when the control agent is off or fails. */
export function questionFor(item: EstimatedItem, flags: readonly string[], ctx: { mealKcal: number; usual: number | null }): string {
  const name = baseName(item);
  if (flags.includes("unusual_amount") && ctx.usual !== null) return `You usually have ${ctx.usual} of ${name}; this says ${item.amount}. Is that right?`.slice(0, MAX_QUESTION);
  if (flags.includes("large_item")) return `${name} comes to ${item.kcal} kcal. Is the portion right?`.slice(0, MAX_QUESTION);
  if (flags.includes("personal_differs")) return `Your saved values for ${name} differ a lot from the food table. Check them.`.slice(0, MAX_QUESTION);
  if (flags.includes("duplicate")) return `${name} is in this meal twice. Keep both?`.slice(0, MAX_QUESTION);
  if (flags.includes("large_meal")) return `This meal adds up to ${Math.round(ctx.mealKcal)} kcal. Is every portion right?`;
  return `Check ${name} before you save.`.slice(0, MAX_QUESTION);
}

const reviewOf = (flags: readonly string[]): Review => (flags.some((f) => ASKS.includes(f)) ? "ask" : flags.length > 0 ? "confirm" : "auto");

/** The flags the rules raise for one line at `amount` (the line's own amount by default). */
export function flagsFor(item: EstimatedItem, personal: readonly PersonalFood[], amount = item.amount): string[] {
  const flags = new Set<string>(item.flags ?? []);
  const kcal = item.amount > 0 ? (item.kcal * amount) / item.amount : item.kcal;
  if (item.confidence === "low") flags.add("low_confidence");
  if ((item.source === "agent" || item.source === "cache") && item.foodId.startsWith("web:")) flags.add("found_online");
  if (kcal > CHECK_LIMITS.itemKcal) flags.add("large_item");
  else flags.delete("large_item");
  const usual = usualAmountFor(item, personal);
  if (usual !== null && (amount > usual * CHECK_LIMITS.usualFactor || amount < usual / CHECK_LIMITS.usualFactor)) flags.add("unusual_amount");
  else flags.delete("unusual_amount");
  return [...flags];
}

/** Tier 1 over a whole meal: every line gets its flags and review, and a question when it is "ask". */
export function checkMeal(items: readonly EstimatedItem[], personal: readonly PersonalFood[] = []): EstimatedItem[] {
  const mealKcal = sumTotals(items).kcal;
  const flagged = items.map((item) => flagsFor(item, personal));
  if (mealKcal > CHECK_LIMITS.mealKcal && items.length > 0) {
    const largest = items.reduce((best, item, i) => (item.kcal > items[best].kcal ? i : best), 0);
    if (!flagged[largest].includes("large_meal")) flagged[largest].push("large_meal");
  }
  // The same food twice in one meal is usually one food read twice (a photo, or "rice ... and rice").
  const seen = new Set<string>();
  items.forEach((item, i) => {
    const key = item.foodId || baseName(item).toLowerCase();
    if (key && seen.has(key) && !flagged[i].includes("duplicate")) flagged[i].push("duplicate");
    seen.add(key);
  });
  return items.map((item, i) => {
    const flags = flagged[i];
    const review = reviewOf(flags);
    const line: EstimatedItem = { ...item, flags, review };
    if (review === "ask") line.question = questionFor(item, flags, { mealKcal, usual: usualAmountFor(item, personal) });
    else delete line.question;
    return line;
  });
}

/** The strictest review among the lines. */
export function mealReview(items: readonly Pick<EstimatedItem, "review">[]): Review {
  if (items.some((i) => i.review === "ask")) return "ask";
  return items.some((i) => i.review === "confirm") ? "confirm" : "auto";
}
