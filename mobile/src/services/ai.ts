import { personalFoods } from '@/data/myFoods';
import type { MealItem, NutritionTotals } from '@/data/types';

import { apiPost, SERVER_URL } from './api';

/**
 * The meal photo estimate. With EXPO_PUBLIC_AI_URL set, the server (server/app/api/meal-estimate)
 * recognizes the foods and takes the nutrition from its food table; the model's API key stays there.
 * Without it, a fixed sample estimate keeps the meal estimate screen usable offline.
 *
 * Every request carries the person's own foods and usual portions (data/myFoods.ts), which the server
 * uses for that answer only. Each line comes back with where its values are from and what the
 * server's checks made of it (server/lib/foods/checks.ts).
 */

/** What the server's checks say about a line: fine as it is, worth a look, or a question to answer. */
export type Review = 'auto' | 'confirm' | 'ask';

/** One step behind an answer, shown in the chat's "Used N tools" row. */
export interface ToolStep {
  name: string;
  detail: string;
}

export interface MealPhoto {
  /** JPEG bytes, base64, already resized by services/media.ts (under ~300 KB). */
  base64: string;
  mimeType: 'image/jpeg';
}

/**
 * One food of an estimate. The server adds the food id, the portion and full nutrition to each
 * item (server/lib/foods/meal.ts), which lets the app rescale a portion (services/portions.ts).
 */
export type EstimatedItem = MealItem &
  Partial<{
    foodId: string;
    amount: number;
    unit: string;
    grams: number;
    confidence: 'low' | 'medium' | 'high';
    freeSugar: number;
    satFat: number;
    fiber: number;
    salt: number;
    fruitVegPortions: number;
    /** Where the values come from, and that source's name ("food table", "Open Food Facts", a site). */
    source: 'personal' | 'table' | 'cache' | 'agent';
    sourceName: string;
    /** The name the food was looked up by, when it was not picked from the table. */
    query: string;
    flags: string[];
    review: Review;
    /** For "ask" and adjusted lines: what to confirm. */
    question: string;
  }>;

export interface MealEstimate {
  items: EstimatedItem[];
  totalKcal: number;
  confidence: 'low' | 'medium' | 'high';
  /** Model id, or "mock". */
  model: string;
  note?: string;
  /** Full nutrition from the server's food table; the day score uses it. Absent in the mock. */
  totals?: NutritionTotals;
  /** The strictest review of the items (absent from older servers and the mock). */
  review?: Review;
  /** How the server reached the answer: lookups, checks and the control agent. */
  tools?: ToolStep[];
}

const SAMPLE_MEALS: MealItem[][] = [
  [
    { name: 'Chicken wrap', kcal: 520, protein: 32, carbs: 48, fat: 21 },
    { name: 'Ayran, 250 ml', kcal: 95, protein: 5, carbs: 7, fat: 5 },
  ],
  [
    { name: 'Latte, 350 ml', kcal: 190, protein: 10, carbs: 18, fat: 7 },
    { name: 'Simit', kcal: 280, protein: 9, carbs: 52, fat: 4 },
  ],
  [
    { name: 'Lentil soup', kcal: 230, protein: 12, carbs: 34, fat: 5 },
    { name: 'Bread, 2 slices', kcal: 160, protein: 6, carbs: 30, fat: 2 },
  ],
];

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function mockEstimate(photo: MealPhoto): Promise<MealEstimate> {
  await wait(900);
  const items = SAMPLE_MEALS[photo.base64.length % SAMPLE_MEALS.length];
  return {
    items,
    totalKcal: items.reduce((s, i) => s + i.kcal, 0),
    confidence: 'low',
    model: 'mock',
    note: "Sample estimate: the server isn't connected.",
  };
}

export const estimateMeal = async (photo: MealPhoto): Promise<MealEstimate> =>
  SERVER_URL ? apiPost<MealEstimate>('/meal-estimate', { image: photo.base64, mimeType: photo.mimeType, personal: await personalFoods() }) : mockEstimate(photo);

/**
 * A typed meal ("lentil soup and 2 slices of bread for lunch") → the same estimate, from server/app/api/meal-text.
 * There is no offline sample here, unlike photos: foods unrelated to what was typed would read as an answer.
 */
export const estimateMealText = async (text: string): Promise<MealEstimate> => apiPost<MealEstimate>('/meal-text', { text, personal: await personalFoods() });

/** One food of a lookup: found or not, where from, and its values at the asked portion. */
export interface FoodLookup {
  /** The name as asked. */
  query: string;
  found: boolean;
  source: EstimatedItem['source'] | null;
  sourceName: string | null;
  confidence: 'low' | 'medium' | 'high';
  flags: string[];
  /** The food at the asked portion (one default portion when none was given); null when not found. */
  item: EstimatedItem | null;
}

/**
 * The values of up to four foods by name, from server/app/api/food-lookup: the person's own foods,
 * the table, the caches and, last, the calorie agent. For a part of the app that asks about a food
 * directly; nothing is saved by it.
 */
export const lookupFoods = async (foods: readonly { name: string; unit?: string; amount?: number }[]): Promise<{ results: FoodLookup[]; tools: ToolStep[] }> =>
  apiPost('/food-lookup', { foods, personal: await personalFoods() });

export const aiMode: 'remote' | 'mock' = SERVER_URL ? 'remote' : 'mock';
