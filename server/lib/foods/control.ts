import { baseName, checkMeal, cleanQuestion, mealReview } from "./checks.ts";
import type { LookupResult } from "./lookup.ts";
import { rescaleItem, sumTotals, type EstimatedItem, type MealEstimate, type ToolStep } from "./meal.ts";
import { usualAmountFor, type PersonalFood } from "./personal.ts";

/**
 * The second tier of the write gate. Lines the rules marked "ask" (checks.ts) go to the control agent,
 * which looks at them with tools of its own and answers per line: fine, a better portion, or a
 * question for the person. It follows the blood-test validator (labs/agents.ts): a second model that
 * checks the first one's work, optionally under its own key. It only runs when a line needs it, once
 * a request, and a slow or failed run costs nothing: the rules' own questions stay on the card.
 * Nothing here saves anything; the person still confirms every meal.
 *
 * This file is pure. The agent itself comes in as a `ControlRunner` (control-agent.ts runs the model).
 */

export interface ControlSettings {
  enabled: boolean;
  /** The agent's own key; undefined means the server's shared key. */
  apiKey?: string;
  maxSteps: number;
  budgetMs: number;
}

/** CONTROL_AGENT=off turns the agent off; CONTROL_AGENT_API_KEY gives it its own key. */
export function controlSettings(env: Record<string, string | undefined>): ControlSettings {
  const apiKey = env.CONTROL_AGENT_API_KEY?.trim();
  return { enabled: env.CONTROL_AGENT?.trim().toLowerCase() !== "off", ...(apiKey ? { apiKey } : {}), maxSteps: 3, budgetMs: 8000 };
}

/** What the agent is shown of a line it must judge. */
export interface ControlLine {
  index: number;
  name: string;
  amount: number;
  unit: string;
  grams: number;
  kcal: number;
  source: string;
  flags: string[];
  usualAmount: number | null;
}

export interface ControlInput {
  mealKcal: number;
  /** True when the portions are the person's own words (a written meal), false when they were guessed from a photo. */
  stated: boolean;
  lines: ControlLine[];
}

export interface Verdict {
  index: number;
  verdict: "ok" | "adjust" | "ask";
  /** For "adjust": the amount in the line's own unit. */
  amount?: number | null;
  /** For "ask": the question for the person. */
  question?: string | null;
}

/** Runs the agent; null (or a throw) when it gave no usable answer in time. */
export type ControlRunner = (input: ControlInput) => Promise<Verdict[] | null>;

export type ControlOutcome = { state: "not_needed" } | { state: "off" } | { state: "failed" } | { state: "done"; ok: number; adjusted: number; asked: number };

/**
 * Tier 2 over a checked meal. The runner is called only when a line is "ask", and at most once.
 * - ok: the line is fine as it is;
 * - adjust: the portion is changed (within the usual bounds) and the line marked for a look;
 * - ask: the agent's question replaces the rules' one, when it is fit to show.
 * A line the agent did not answer keeps the rules' question.
 *
 * `stated` says the portions are the person's own words (a written meal). Those are never changed
 * for them: an "adjust" becomes a question that offers the other amount.
 */
export async function controlMeal(
  items: readonly EstimatedItem[],
  personal: readonly PersonalFood[],
  run: ControlRunner | null,
  { stated = false }: { stated?: boolean } = {},
): Promise<{ items: EstimatedItem[]; outcome: ControlOutcome }> {
  const asked = items.map((item, index) => ({ item, index })).filter(({ item }) => item.review === "ask");
  if (asked.length === 0) return { items: [...items], outcome: { state: "not_needed" } };
  if (!run) return { items: [...items], outcome: { state: "off" } };

  const input: ControlInput = {
    mealKcal: sumTotals(items).kcal,
    stated,
    lines: asked.map(({ item, index }) => ({
      index,
      name: item.name,
      amount: item.amount,
      unit: item.unit,
      grams: item.grams,
      kcal: item.kcal,
      source: item.sourceName ?? item.source ?? "food table",
      flags: item.flags ?? [],
      usualAmount: usualAmountFor(item, personal),
    })),
  };

  let verdicts: Verdict[] | null = null;
  try {
    verdicts = await run(input);
  } catch {
    verdicts = null;
  }
  if (!verdicts) return { items: [...items], outcome: { state: "failed" } };

  const out = [...items];
  const count = { ok: 0, adjusted: 0, asked: 0 };
  for (const { item, index } of asked) {
    const v = verdicts.find((x) => x.index === index);
    if (!v) {
      count.asked++;
      continue;
    }
    if (v.verdict === "ok") {
      const fine: EstimatedItem = { ...item, review: "auto" };
      delete fine.question;
      out[index] = fine;
      count.ok++;
      continue;
    }
    if (v.verdict === "adjust" && typeof v.amount === "number" && Number.isFinite(v.amount) && v.amount > 0) {
      const changed = rescaleItem(item, v.amount);
      if (changed.amount !== item.amount && stated) {
        out[index] = { ...item, question: `Did you have ${item.amount} of ${baseName(item)}, or ${changed.amount}?`.slice(0, 120) };
        count.asked++;
        continue;
      }
      if (changed.amount !== item.amount) {
        out[index] = {
          ...changed,
          flags: [...new Set([...(item.flags ?? []), "adjusted"])],
          review: "confirm",
          question: `Portion changed from ${item.amount} to ${changed.amount}. Check it before you save.`,
        };
        count.adjusted++;
        continue;
      }
    }
    out[index] = { ...item, question: (v.verdict === "ask" && cleanQuestion(v.question)) || item.question };
    count.asked++;
  }
  return { items: out, outcome: { state: "done", ...count } };
}

const MAX_STEPS = 8;
const MAX_DETAIL = 80;

const step = (name: string, detail: string): ToolStep => ({ name, detail: detail.length > MAX_DETAIL ? `${detail.slice(0, MAX_DETAIL - 1).trimEnd()}…` : detail });

const counted = (parts: [number, string][]) =>
  parts
    .filter(([n]) => n > 0)
    .map(([n, label]) => `${n} ${label}`)
    .join(", ");

function lookupDetail(r: LookupResult): string {
  const name = r.query.slice(0, 40);
  switch (r.source) {
    case "personal":
      return `${name}: your foods`;
    case "table":
      return `${name}: food table`;
    case "cache":
      return `${name}: shared cache (${r.sourceName})`;
    case "agent":
      return `${name}: calorie agent (${r.sourceName})`;
    default:
      return `${name}: not found`;
  }
}

/**
 * How an answer was reached, for the app's "Used N tools" row: where each looked-up food came from,
 * what the rules said, and what the control agent did. Food names only: no text of the person's.
 */
export function traceSteps(results: readonly LookupResult[], items: readonly EstimatedItem[], outcome: ControlOutcome | null): ToolStep[] {
  const steps = results.slice(0, 5).map((r) => step("lookup_food", lookupDetail(r)));
  if (items.length > 0) {
    const n = (review: string) => items.filter((i) => (i.review ?? "auto") === review).length;
    steps.push(step("check_meal", counted([[n("auto"), "auto"], [n("confirm"), "to check"], [n("ask"), "to ask"]])));
  }
  if (outcome?.state === "done") steps.push(step("control_agent", counted([[outcome.ok, "confirmed"], [outcome.adjusted, "portion adjusted"], [outcome.asked, "asked"]])));
  else if (outcome?.state === "off") steps.push(step("control_agent", "off, the rules' questions stand"));
  else if (outcome?.state === "failed") steps.push(step("control_agent", "no answer in time, the rules' questions stand"));
  return steps.slice(0, MAX_STEPS);
}

/**
 * Both tiers over an estimate: the rules, then the control agent for the lines that need it. Totals
 * follow an adjusted portion, and the answer carries how it was reached.
 */
export async function reviewEstimate(
  estimate: MealEstimate,
  results: readonly LookupResult[],
  personal: readonly PersonalFood[],
  run: ControlRunner | null,
  opts: { stated?: boolean } = {},
): Promise<MealEstimate> {
  const checked = checkMeal(estimate.items, personal);
  const { items, outcome } = await controlMeal(checked, personal, run, opts);
  const totals = sumTotals(items);
  return { ...estimate, items, totalKcal: totals.kcal, totals, review: mealReview(items), tools: traceSteps(results, items, outcome) };
}
