import { addDoc, arrayUnion, collection, doc, increment, serverTimestamp, updateDoc } from 'firebase/firestore';

import type { ActivityType } from '@/data/types';
import { db } from '@/lib/firebase';

/**
 * The scoring system's single entry point. Screens call `recordActivity` when something worth
 * points happens; everything about how many points and which badges lives in this file.
 * The tables below are placeholders for the scoring team to replace.
 */

export type ActivityMeta = Record<string, string | number | boolean>;

export interface Activity {
  type: ActivityType;
  meta?: ActivityMeta;
}

/** Points per activity. Placeholder values. */
export const POINTS: Record<ActivityType, number> = {
  simulation_run: 5,
  night_logged: 10,
  meal_logged: 5,
  post_created: 10,
  post_liked: 1,
  card_shared: 15,
  experiment_run: 20,
};

export interface Badge {
  id: string;
  name: string;
  /** Placeholder rule: decides from the activity just recorded. */
  earnedBy: (a: Required<Activity>) => boolean;
}

/** The five badges from the demo page. */
export const BADGES: readonly Badge[] = [
  { id: 'first_simulation', name: 'First simulation', earnedBy: (a) => a.type === 'simulation_run' },
  { id: 'logging_streak_7', name: '7-night logging streak', earnedBy: (a) => a.type === 'night_logged' && Number(a.meta.streak ?? 0) >= 7 },
  { id: 'time_traveller', name: 'Time traveller: 10 years', earnedBy: (a) => a.type === 'simulation_run' && a.meta.horizon === 3650 },
  { id: 'two_week_experiment', name: 'Two-week experiment', earnedBy: (a) => a.type === 'experiment_run' },
  { id: 'first_share', name: 'First share', earnedBy: (a) => a.type === 'card_shared' },
];

/**
 * Logs the activity to users/{uid}/events and adds its points and any new badges to the profile.
 * Returns the names of badges earned just now, so the screen can celebrate them.
 *
 * Points are written by the client, so a determined user could cheat. Moving this to a
 * server (Cloud Functions needs the paid Blaze plan) is the fix if it ever matters.
 */
export async function recordActivity(uid: string, activity: Activity, earnedBefore: readonly string[] = []): Promise<string[]> {
  const a = { type: activity.type, meta: activity.meta ?? {} };
  const points = POINTS[a.type] ?? 0;
  const fresh = BADGES.filter((b) => !earnedBefore.includes(b.id) && b.earnedBy(a));
  await addDoc(collection(db, 'users', uid, 'events'), { ...a, points, at: serverTimestamp() });
  await updateDoc(doc(db, 'users', uid), {
    points: increment(points),
    ...(fresh.length ? { badges: arrayUnion(...fresh.map((b) => b.id)) } : {}),
  });
  return fresh.map((b) => b.name);
}
