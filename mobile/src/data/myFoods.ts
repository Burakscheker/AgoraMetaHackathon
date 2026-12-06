import { collection, doc, getDocs, increment, limit, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';

import { auth, db } from '@/lib/firebase';
import type { EstimatedItem } from '@/services/ai';
import { foodName, hasPortion } from '@/services/portions';

/**
 * A person's own foods: users/{uid}/myFoods/{key}. Only what a meal history cannot tell is kept here:
 * - a food found outside the table that they saved, with its values, so it is not researched again;
 * - a portion they corrected, as their usual amount of that food.
 * How often each food is eaten is not stored; it can be counted from the meals.
 * The most used entries go to the server with a meal request (services/ai.ts), which uses them for
 * that answer and stores nothing. The security rules keep the collection private to its owner.
 */

/** One entry as the server reads it (server/lib/foods/personal.ts). */
export interface PersonalFood {
  name: string;
  aliases?: string[];
  foodId?: string;
  unit: string;
  usualAmount?: number;
  gramsPerUnit?: number;
  per100?: Record<(typeof VALUE_KEYS)[number], number>;
  source?: string;
}

const VALUE_KEYS = ['kcal', 'protein', 'carbs', 'freeSugar', 'fat', 'satFat', 'fiber', 'salt'] as const;
/** The server takes at most this many. */
const MAX_SENT = 20;

const col = (uid: string) => collection(db, 'users', uid, 'myFoods');

/** "Ülker Albeni" → "ulker_albeni": a document id, as server/lib/foods/meal.ts foodKey. */
export function foodKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/̇/g, '')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 80);
}

const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const positive = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);

/** A stored document as an entry for the server; null when it lacks a name or a unit. */
function toEntry(data: Record<string, unknown>): PersonalFood | null {
  const name = text(data.name, 60);
  const unit = text(data.unit, 20);
  if (!name || !unit) return null;
  const entry: PersonalFood = { name, unit };
  const aliases = Array.isArray(data.aliases) ? data.aliases.flatMap((a) => text(a, 60) ?? []).slice(0, 5) : [];
  if (aliases.length) entry.aliases = aliases;
  const foodId = text(data.foodId, 80);
  if (foodId) entry.foodId = foodId;
  const usual = positive(data.usualAmount);
  if (usual) entry.usualAmount = usual;
  const grams = positive(data.gramsPerUnit);
  const per100 = data.per100 as Record<string, unknown> | undefined;
  if (grams && per100 && VALUE_KEYS.every((k) => typeof per100[k] === 'number')) {
    entry.gramsPerUnit = grams;
    entry.per100 = Object.fromEntries(VALUE_KEYS.map((k) => [k, per100[k] as number])) as PersonalFood['per100'];
  }
  const source = text(data.source, 60);
  if (source) entry.source = source;
  return entry;
}

let cached: { uid: string; at: number; list: PersonalFood[] } | null = null;
const FRESH_MS = 60_000;

/**
 * The signed-in person's most used own foods, for a meal request. Never throws: without them the
 * meal is read just the same, only less personally.
 */
export async function personalFoods(): Promise<PersonalFood[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) return [];
  if (cached && cached.uid === uid && Date.now() - cached.at < FRESH_MS) return cached.list;
  try {
    const snap = await getDocs(query(col(uid), orderBy('uses', 'desc'), limit(MAX_SENT)));
    const list = snap.docs.flatMap((d) => toEntry(d.data()) ?? []);
    cached = { uid, at: Date.now(), list };
    return list;
  } catch {
    return [];
  }
}

const round = (n: number, key: string) => (key === 'kcal' ? Math.round(n) : key === 'salt' ? Math.round(n * 100) / 100 : Math.round(n * 10) / 10);

/** The values of a saved line per 100 g, or null when the line does not carry all of them. */
function per100Of(item: EstimatedItem): PersonalFood['per100'] | null {
  const grams = item.grams;
  if (!(typeof grams === 'number' && grams > 0)) return null;
  const out = {} as NonNullable<PersonalFood['per100']>;
  for (const k of VALUE_KEYS) {
    const v = item[k];
    if (typeof v !== 'number') return null;
    out[k] = round((v * 100) / grams, k);
  }
  return out;
}

/** A meal line as it was estimated and as it was saved (the same item when the portion was not touched). */
export interface SavedLine {
  estimated: EstimatedItem;
  item: EstimatedItem;
}

/**
 * Called after a meal is saved: remembers what the person confirmed. A food found outside the table
 * is kept with its values; a portion they changed becomes their usual amount of that food. Lines
 * taken from the table as estimated leave nothing behind. Never throws: the meal is already saved.
 */
export async function rememberMeal(uid: string, lines: readonly SavedLine[]): Promise<void> {
  const writes: Promise<void>[] = [];
  for (const { estimated, item } of lines) {
    const foodId = item.foodId;
    if (!foodId || !hasPortion(item)) continue;
    const online = foodId.startsWith('web:');
    const corrected = item.amount !== estimated.amount;
    if (!online && !corrected) continue;
    const name = foodName(item).slice(0, 60);
    const key = online ? foodKey(foodId.slice(4)) : foodKey(foodId);
    if (!name || !key) continue;

    const data: Record<string, unknown> = { name, foodId, unit: item.unit, uses: increment(1), updatedAt: serverTimestamp() };
    if (corrected) data.usualAmount = item.amount;
    const isGrams = item.unit === 'gram' || item.unit === 'g';
    const per100 = online && !isGrams ? per100Of(item) : null;
    if (per100 && typeof item.grams === 'number') {
      data.per100 = per100;
      data.gramsPerUnit = Math.round(item.grams / (item.amount as number));
      if (item.sourceName) data.source = item.sourceName.slice(0, 60);
    }
    // The name it was asked by ("albeni"), so the same words find it next time.
    const asked = item.query && foodKey(item.query) !== foodKey(name) ? item.query.slice(0, 60) : null;
    if (asked) data.aliases = [asked];
    writes.push(setDoc(doc(col(uid), key), data, { merge: true }));
  }
  if (writes.length === 0) return;
  await Promise.allSettled(writes);
  cached = null;
}
