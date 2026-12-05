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

function start(photo: PickedImage | null, text: string | null, estimate: Promise<MealEstimate>): MealDraft {
  // The screen awaits it later; this keeps an early failure from being reported as unhandled.
  estimate.catch(() => undefined);
  current = { id: ++counter, photo, text, estimate };
  return current;
}

export const draftFromPhoto = (photo: PickedImage) => start(photo, null, estimateMeal({ base64: photo.base64, mimeType: 'image/jpeg' }));

export const draftFromText = (text: string) => start(null, text, estimateMealText(text));

export const currentDraft = () => current;

export function clearDraft(): void {
  current = null;
}
