import type { NutritionTotals } from '@/data/types';

import type { EstimatedItem } from './ai';

/**
 * Portion edits on a meal estimate. Server items carry their portion (amount + unit) and full
 * nutrition, all linear in the amount, so changing a portion rescales every value. Items without a
 * portion (the offline sample, hand-added foods) keep their values.
 */

/**
 * Unit ids from server/lib/foods/data.ts → English, singular and plural. The older Turkish ids and
 * their English counterparts both map here, so meals saved before and after the switch read the same.
 */
const UNITS: Record<string, readonly [string, string]> = {
  porsiyon: ['portion', 'portions'],
  portion: ['portion', 'portions'],
  kase: ['bowl', 'bowls'],
  bowl: ['bowl', 'bowls'],
  adet: ['piece', 'pieces'],
  piece: ['piece', 'pieces'],
  dilim: ['slice', 'slices'],
  slice: ['slice', 'slices'],
  bardak: ['glass', 'glasses'],
  glass: ['glass', 'glasses'],
  kutu: ['can', 'cans'],
  can: ['can', 'cans'],
  sise: ['bottle', 'bottles'],
  bottle: ['bottle', 'bottles'],
  fincan: ['cup', 'cups'],
  cup: ['cup', 'cups'],
  paket: ['pack', 'packs'],
  pack: ['pack', 'packs'],
  yemek_kasigi: ['tbsp', 'tbsp'],
  tbsp: ['tbsp', 'tbsp'],
  tatli_kasigi: ['tsp', 'tsp'],
  tsp: ['tsp', 'tsp'],
  avuc: ['handful', 'handfuls'],
  handful: ['handful', 'handfuls'],
  gram: ['g', 'g'],
  g: ['g', 'g'],
};

/** A unit id as shown for `amount`: "bowl", "slices", "g". Unknown ids show as they are. */
export function unitLabel(unit: string, amount = 1): string {
  const u = UNITS[unit];
  return u ? (amount > 1 ? u[1] : u[0]) : unit;
}

const NUTRIENT_KEYS = ['kcal', 'protein', 'carbs', 'freeSugar', 'fat', 'satFat', 'fiber', 'salt', 'fruitVegPortions'] as const;

/** True when the item can be rescaled. */
export const hasPortion = (i: EstimatedItem) => typeof i.amount === 'number' && i.amount > 0 && typeof i.unit === 'string';

const isGrams = (unit: unknown) => unit === 'gram' || unit === 'g';

/** "Lentil soup, 1 bowl (250 g)" → "Lentil soup" (the portion is shown by the stepper). */
export function foodName(i: EstimatedItem): string {
  // The server names an item "<food>, <amount> <unit> (<grams> g)". Older saved names may have a decimal comma ("0,5 kase").
  return hasPortion(i) ? i.name.replace(/,\s*\d+(?:[.,]\d+)?\s*[^,]*$/, '') : i.name;
}

/** "1 bowl", "0.5 portion", "2 slices", "150 g". */
export function portionLabel(i: EstimatedItem): string {
  if (!hasPortion(i)) return '';
  const amount = i.amount as number;
  if (isGrams(i.unit)) return `${Math.round(amount)} g`;
  return `${amount} ${unitLabel(i.unit as string, amount)}`;
}

/** The item's full name in the server's format: "Lentil soup, 1 bowl (250 g)"; grams are left out when the unit is grams. */
export function portionName(base: string, i: EstimatedItem): string {
  const label = portionLabel(i);
  if (!label) return base;
  const grams = !isGrams(i.unit) && typeof i.grams === 'number' ? ` (${Math.round(i.grams)} g)` : '';
  return `${base}, ${label}${grams}`;
}

/** The next portion up or down: half units (min 0.5, max 10), or 25 g steps (min 25, max 1500). */
export function stepAmount(i: EstimatedItem, dir: 1 | -1): number | null {
  if (!hasPortion(i)) return null;
  const amount = i.amount as number;
  const grams = isGrams(i.unit);
  const step = grams ? 25 : 0.5;
  const next = Math.round((amount + dir * step) / step) * step;
  const [lo, hi] = grams ? [25, 1500] : [0.5, 10];
  return next < lo || next > hi ? null : next;
}

const round = (n: number, key: string) => (key === 'kcal' ? Math.round(n) : key === 'salt' ? Math.round(n * 100) / 100 : Math.round(n * 10) / 10);

/** The item at a new amount, every value scaled. */
export function scaleItem(i: EstimatedItem, amount: number): EstimatedItem {
  if (!hasPortion(i)) return i;
  const f = amount / (i.amount as number);
  const out: EstimatedItem = { ...i, amount };
  for (const k of NUTRIENT_KEYS) {
    const v = i[k];
    if (typeof v === 'number') out[k] = round(v * f, k);
  }
  if (typeof i.grams === 'number') out.grams = Math.round(i.grams * f);
  if (portionLabel(out)) out.name = portionName(foodName(i), out);
  return out;
}

/** Full nutrition of the items, or null when any item lacks it (then the day score skips the meal). */
export function totalsOf(items: readonly EstimatedItem[]): NutritionTotals | null {
  if (items.length === 0) return null;
  const full = items.every((i) => NUTRIENT_KEYS.every((k) => typeof i[k] === 'number'));
  if (!full) return null;
  const t = {} as NutritionTotals;
  for (const k of NUTRIENT_KEYS) t[k] = round(items.reduce((s, i) => s + (i[k] as number), 0), k);
  return t;
}

/** Protein, carbs and fat of a list of meal items, in grams. */
export function macros(items: readonly { protein: number; carbs: number; fat: number }[]) {
  return {
    protein: Math.round(items.reduce((s, i) => s + (i.protein || 0), 0)),
    carbs: Math.round(items.reduce((s, i) => s + (i.carbs || 0), 0)),
    fat: Math.round(items.reduce((s, i) => s + (i.fat || 0), 0)),
  };
}
