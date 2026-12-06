import type { Review, ToolStep } from "../foods/meal.ts";
import { LIMITS, type Field, type LogModelOutput, type LogParse } from "./normalize.ts";

/**
 * A daily note's fields in the terms of the write gate (foods/checks.ts), so the app shows a note's
 * card like a meal's. The rules themselves are normalizeLog's and stay there:
 *   auto     the value was read and is in the usual range;
 *   confirm  read and stored, but high or low enough to be worth a look;
 *   ask      outside the plausible range: not stored, and normalizeLog's question goes with it.
 * No model looks at a note a second time; these checks are enough for a handful of numbers.
 */

export interface LogCheck {
  /** The field of the entry: "sleep", "steps", "waterMl"… */
  field: "sleep" | Exclude<Field, "sleepHours">;
  review: Review;
  flags: string[];
  question?: string;
}

/** Stored without a question, but marked for a look: [below, above]. */
const UNUSUAL: Record<Field, [number, number]> = {
  sleepHours: [3, 12],
  steps: [0, 30_000],
  exerciseMinutes: [0, 240],
  waterMl: [0, 5000],
  cigarettes: [0, 40],
  hookahSessions: [0, 4],
  alcoholDrinks: [0, 8],
};

export function reviewLog(raw: LogModelOutput, parse: LogParse): LogCheck[] {
  const checks: LogCheck[] = [];
  const add = (field: Field, stored: number | undefined, read: number | null) => {
    const name = field === "sleepHours" ? "sleep" : field;
    if (stored !== undefined) {
      const [low, high] = UNUSUAL[field];
      const unusual = stored < low || stored > high;
      checks.push({ field: name, review: unusual ? "confirm" : "auto", flags: unusual ? ["unusual_value"] : [] });
    } else if (read !== null && Number.isFinite(read)) {
      const question = parse.questions.find((q) => q.includes(`The ${LIMITS[field].label} I read`));
      checks.push({ field: name, review: "ask", flags: ["out_of_range"], ...(question ? { question } : {}) });
    }
  };
  add("sleepHours", parse.entry.sleep?.hours, raw.sleepHours);
  for (const field of ["steps", "exerciseMinutes", "waterMl", "cigarettes", "hookahSessions", "alcoholDrinks"] as const) add(field, parse.entry[field], raw[field]);
  return checks;
}

/** The normalize step for the app's "Used N tools" row: counts only, nothing the person wrote. */
export function logTrace(checks: readonly LogCheck[], questions: readonly string[]): ToolStep[] {
  const n = (review: Review) => checks.filter((c) => c.review === review).length;
  const parts = [
    [n("auto") + n("confirm"), "kept"],
    [n("confirm"), "to check"],
    [n("ask"), "out of range"],
    [questions.length, questions.length === 1 ? "question" : "questions"],
  ] as const;
  const detail = parts
    .filter(([count]) => count > 0)
    .map(([count, label]) => `${count} ${label}`)
    .join(", ");
  return [{ name: "normalize_daily_log", detail: detail || "nothing to log" }];
}
