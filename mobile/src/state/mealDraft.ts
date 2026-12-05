import { useState, useSyncExternalStore } from 'react';

import { estimateMeal, estimateMealText } from '@/services/ai';
import type { MealEstimate } from '@/services/ai';
import type { PickedImage } from '@/services/media';

/**
 * Hands a meal from the camera, the gallery or a typed description to the estimate screen
 * (app/(tabs)/food/estimate.tsx). Kept in memory: a photo is too large for route params, and an
 * unsaved estimate does not need to outlive the app.
 */
export interface MealDraft {
  id: number;
  photo: PickedImage | null;
  text: string | null;
  estimate: Promise<MealEstimate>;
}

let current: MealDraft | null = null;
let counter = 0;
const listeners = new Set<() => void>();

function set(next: MealDraft | null) {
  current = next;
  for (const listener of listeners) listener();
}

function start(photo: PickedImage | null, text: string | null, estimate: Promise<MealEstimate>): MealDraft {
  // The screen awaits it later; this keeps an early failure from being reported as unhandled.
  estimate.catch(() => undefined);
  const draft = { id: ++counter, photo, text, estimate };
  set(draft);
  return draft;
}

export const draftFromPhoto = (photo: PickedImage) => start(photo, null, estimateMeal({ base64: photo.base64, mimeType: 'image/jpeg' }));

export const draftFromText = (text: string) => start(null, text, estimateMealText(text));

export const currentDraft = () => current;

export function clearDraft(): void {
  set(null);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/**
 * The draft the estimate screen shows: always the newest, so a photo taken while an older estimate
 * is still open replaces it there. A cleared draft (saved or retaken) stays on screen while it closes.
 */
export function useLatestDraft(): MealDraft | null {
  const latest = useSyncExternalStore(subscribe, currentDraft);
  const [shown, setShown] = useState(latest);
  if (latest !== null && latest !== shown) setShown(latest);
  return latest ?? shown;
}
