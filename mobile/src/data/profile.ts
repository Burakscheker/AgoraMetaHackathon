import { collection, doc, getDoc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';

import type { DayPlan } from '@/engine';
import { db } from '@/lib/firebase';

import type { Subscribe } from './useLive';
import { withId } from './types';
import type { HabitsDoc, UserProfile, WithId } from './types';

export const userDoc = (uid: string) => doc(db, 'users', uid);
const habitsDoc = (uid: string) => doc(db, 'users', uid, 'settings', 'habits');

/** Creates users/{uid} on first sign-in and leaves an existing profile alone. */
export async function ensureProfile(uid: string, displayName: string, persona: UserProfile['persona'] = null): Promise<void> {
  const ref = userDoc(uid);
  if ((await getDoc(ref)).exists()) return;
  const name = displayName.trim() || 'Someone';
  await setDoc(ref, {
    displayName: name,
    avatar: name.charAt(0).toUpperCase(),
    points: 0,
    badges: [],
    persona,
    createdAt: serverTimestamp(),
  });
}

export const watchProfile =
  (uid: string): Subscribe<WithId<UserProfile> | null> =>
  (onData, onError) =>
    onSnapshot(userDoc(uid), (s) => onData(s.exists() ? withId<UserProfile>(s) : null), onError);

/** Top 20 by health score, for the leaderboard. People without a score yet are not listed. */
export const watchLeaderboard: Subscribe<WithId<UserProfile>[]> = (onData, onError) =>
  onSnapshot(
    query(collection(db, 'users'), orderBy('healthScore', 'desc'), limit(20)),
    (s) => onData(s.docs.map((d) => withId<UserProfile>(d))),
    onError,
  );

/** This person's usual day (the lab's current arm), or null if never saved. */
export async function getHabits(uid: string): Promise<DayPlan | null> {
  const s = await getDoc(habitsDoc(uid));
  if (!s.exists()) return null;
  const { updatedAt: _updatedAt, ...plan } = s.data() as HabitsDoc;
  return plan;
}

export async function saveHabits(uid: string, plan: DayPlan): Promise<void> {
  await setDoc(habitsDoc(uid), { ...plan, updatedAt: serverTimestamp() });
}
