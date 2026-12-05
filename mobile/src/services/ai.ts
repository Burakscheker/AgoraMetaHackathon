import type { MealItem } from '@/data/types';
import { parseWhatIf } from '@/engine';
import type { Lever, WhatIfSummary } from '@/engine';
import { auth } from '@/lib/firebase';

/**
 * Everything the app asks a language model goes through this file.
 *
 * Today `mockAi` answers offline. When the AI team's service is up, set EXPO_PUBLIC_AI_URL
 * in mobile/.env and `httpAi` calls it with the JSON contract in README → "For the AI team".
 * The model (Muse Glimmer) and its API key live in that service, never in the app.
 * The language model never produces the simulation's numbers: those come from src/engine.
 */

export interface MealPhoto {
  /** JPEG bytes, base64, already resized by services/media.ts (under ~300 KB). */
  base64: string;
  mimeType: 'image/jpeg';
}

export interface MealEstimate {
  items: MealItem[];
  totalKcal: number;
  confidence: 'low' | 'medium' | 'high';
  /** Model id, or "mock". */
  model: string;
  /** Shown under the estimate, e.g. "portion size is a guess". */
  note?: string;
}

export interface WhatIfParse {
  lever: Lever;
  /** Set when the question is about drugs, doses or diagnosis: a polite refusal to show. */
  refused?: string;
}

export interface AiService {
  /** Photo of a meal or drink → items with calories and macros. */
  estimateMeal(photo: MealPhoto): Promise<MealEstimate>;
  /** Free-text "what if" question → the lever to simulate (the intake agent). */
  parseWhatIf(question: string, current: Lever): Promise<WhatIfParse>;
  /** One or two sentences explaining a result, in ranges, never as a promise. */
  explain(question: string, summary: WhatIfSummary): Promise<string>;
}

const SAFETY_REFUSAL = 'HealthOps covers habits only: no drugs, doses or diagnosis. For those, please ask a doctor or pharmacist.';
const UNSAFE = /melatonin|pill|drug|medic|dose|dosage|supplement|xanax|antidepress|diagnos|disorder|apnea|insomnia/i;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Fixed sample plates so the Snap screen works before the model is connected. */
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

export const mockAi: AiService = {
  async estimateMeal(photo) {
    await wait(900);
    const items = SAMPLE_MEALS[photo.base64.length % SAMPLE_MEALS.length];
    return {
      items,
      totalKcal: items.reduce((s, i) => s + i.kcal, 0),
      confidence: 'low',
      model: 'mock',
      note: 'Demo estimate: the photo model is not connected yet.',
    };
  },
  async parseWhatIf(question, current) {
    if (UNSAFE.test(question)) return { lever: current, refused: SAFETY_REFUSAL };
    return { lever: parseWhatIf(question, current) };
  },
  async explain(question, s) {
    const lo = Math.round(s.perNightMin[0]),
      hi = Math.round(s.perNightMin[1]);
    return lo >= 0
      ? `If you keep this change, a typical night likely gains ${lo} to ${hi} minutes of sleep. It is a range, because adherence and your own nights vary.`
      : `This change probably costs ${Math.abs(hi)} to ${Math.abs(lo)} minutes of sleep a night.`;
  },
};

const AI_URL = process.env.EXPO_PUBLIC_AI_URL?.replace(/\/$/, '');

/** Calls the server (server/app/api) as the signed-in user; it verifies the Firebase ID token. */
async function post<T>(path: string, body: unknown): Promise<T> {
  const token = await auth.currentUser?.getIdToken();
  const res = await fetch(`${AI_URL}/api${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  // The server's error messages are written to be shown to the person.
  if (!res.ok || !data) throw new Error(data?.error ?? `AI service ${path} answered ${res.status}.`);
  return data;
}

export const httpAi: AiService = {
  estimateMeal: (photo) => post<MealEstimate>('/meal-estimate', { image: photo.base64, mimeType: photo.mimeType }),
  parseWhatIf: (question, current) => post<WhatIfParse>('/whatif-parse', { question, current }),
  explain: async (question, summary) => (await post<{ text: string }>('/explain', { question, summary })).text,
};

export const ai: AiService = AI_URL ? httpAi : mockAi;
export const aiMode: 'remote' | 'mock' = AI_URL ? 'remote' : 'mock';
