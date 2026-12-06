import type { MealItem } from '@/data/types';

import type { EstimatedItem, Review } from './ai';
import { foodName } from './portions';

/**
 * The server's checks on a meal line or a daily-log field, as the app shows them. Both come with a
 * review ("auto", "confirm", "ask"), flags and, for "ask", a question; a line from an older server or
 * the offline sample has none and reads as "auto".
 */

/** One field of a daily note as the server reviewed it (server/lib/log/review.ts). */
export interface LogCheck {
  field: string;
  review: Review;
  flags: string[];
  question?: string;
}

const LOG_FIELDS: Record<string, string> = {
  sleep: 'Sleep',
  steps: 'Steps',
  exerciseMinutes: 'Exercise',
  waterMl: 'Water',
  cigarettes: 'Cigarettes',
  hookahSessions: 'Hookah',
  alcoholDrinks: 'Alcohol',
};

/** True when a line should carry the "Check" mark. */
export const needsLook = (i: { review?: Review }) => i.review === 'confirm' || i.review === 'ask';

/** Where a line's values come from, when it is not simply the food table: "your foods", "web: nutrola.app". */
export function sourceLabel(i: EstimatedItem): string | null {
  if (i.source === 'personal') return 'your foods';
  if ((i.source === 'agent' || i.source === 'cache') && i.foodId?.startsWith('web:')) return `web: ${i.sourceName ?? 'online'}`;
  return null;
}

/**
 * What to say under a marked meal line: the server's question, or why it is marked. A line that is
 * marked only because its values were found online gets no sentence of its own: the estimate's note
 * and the line's source label already say so.
 */
export function mealNote(i: EstimatedItem): string | null {
  if (!needsLook(i)) return null;
  if (i.question) return i.question;
  const flags = i.flags ?? [];
  if (flags.includes('low_confidence')) return 'The portion is a guess. Check it.';
  if (flags.includes('found_online')) return null;
  return 'Check this before you save.';
}

/** What to say about a marked daily-log field. */
export function logNote(c: LogCheck): string | null {
  if (!needsLook(c)) return null;
  if (c.question) return c.question;
  return `${LOG_FIELDS[c.field] ?? c.field}: this is an unusual value. Check it.`;
}

/** The notes of a whole card, meal lines first: each as "Food: note". */
export function cardNotes(items: readonly EstimatedItem[], checks: readonly LogCheck[] = []): string[] {
  const meal = items.flatMap((i) => {
    const note = mealNote(i);
    // A question already names its food; a plain reason needs the name in front.
    return note ? [i.question ? note : `${foodName(i)}: ${note}`] : [];
  });
  return [...meal, ...checks.flatMap((c) => logNote(c) ?? [])];
}

const REVIEW_FIELDS = ['flags', 'review', 'question'] as const;

/**
 * A line as it is saved with a meal: the checks belong to the estimate, not to the meal, so they are
 * left out; the source stays, as a record of where the values came from.
 */
export function savedItem<T extends MealItem>(item: T): T {
  const out = { ...item } as T & Partial<Record<(typeof REVIEW_FIELDS)[number], unknown>>;
  for (const k of REVIEW_FIELDS) delete out[k];
  return out;
}

/** A line the person changed by hand has been looked at: its mark and question go. */
export function looked(item: EstimatedItem): EstimatedItem {
  const out: EstimatedItem = { ...item, review: 'auto' };
  delete out.question;
  return out;
}
