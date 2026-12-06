import type { Intensity, WorkoutType } from '@/data/types';

import { apiPost, SERVER_URL } from './api';

/** A workout read from a chat message by the server (/api/workout-parse), shown on a card before it is saved. */
export interface ChatWorkout {
  type: WorkoutType;
  /** Null when the message gave no duration: the chat asks for it instead of showing a card. */
  minutes: number | null;
  distanceKm: number | null;
  intensity: Intensity;
  name: string;
}

/** The workout in a message, or null when it is not about one or there is no server. */
export async function parseWorkout(text: string): Promise<ChatWorkout | null> {
  if (!SERVER_URL) return null;
  const res = await apiPost<{ workout: ChatWorkout | null }>('/workout-parse', { text });
  return res.workout;
}

/** "6:00 /km" for a run or walk with a distance, else null. */
export function paceOf(w: { type: WorkoutType; minutes: number | null; distanceKm: number | null }): string | null {
  if (!w.minutes || !w.distanceKm || (w.type !== 'kosu' && w.type !== 'yuruyus')) return null;
  const perKm = w.minutes / w.distanceKm;
  const min = Math.floor(perKm);
  const sec = Math.round((perKm - min) * 60);
  return sec === 60 ? `${min + 1}:00 /km` : `${min}:${String(sec).padStart(2, '0')} /km`;
}

/** "5 km" / "1.5 km". */
export const km = (d: number) => `${Number.isInteger(d) ? d : d.toFixed(1)} km`;
