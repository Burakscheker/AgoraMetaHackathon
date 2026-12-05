import { collection, doc, limitToLast, onSnapshot, orderBy, query, serverTimestamp, setDoc } from 'firebase/firestore';

import type { Night } from '@/engine';
import { db } from '@/lib/firebase';

import type { Subscribe } from './useLive';
import { withId } from './types';
import type { NightDoc, WithId } from './types';

const nightsCol = (uid: string) => collection(db, 'users', uid, 'nights');

/** Firestore field names to the engine's short ones. */
export const toNight = (d: NightDoc): Night => ({
  c: d.lastCaffeine,
  s: d.screenOff,
  b: d.bedtime,
  sl: d.sleepHours,
  fo: d.focusHours,
  en: d.energy,
});

/** The last 60 nights, oldest first (the order the regression was fitted in on the demo). */
export const watchNights =
  (uid: string): Subscribe<WithId<NightDoc>[]> =>
  (onData, onError) =>
    onSnapshot(
      query(nightsCol(uid), orderBy('date', 'asc'), limitToLast(60)),
      (s) => onData(s.docs.map((d) => withId<NightDoc>(d))),
      onError,
    );

export type NightInput = Omit<NightDoc, 'source' | 'createdAt'>;

/** One document per evening: logging the same date again overwrites it. */
export async function logNight(uid: string, night: NightInput): Promise<void> {
  await setDoc(doc(nightsCol(uid), night.date), { ...night, source: 'log', createdAt: serverTimestamp() });
}

/** Local calendar date as yyyy-mm-dd. */
export function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Consecutive logged evenings ending at the latest one. */
export function streak(dates: readonly string[]): number {
  const set = new Set(dates);
  const sorted = [...dates].sort();
  const latest = sorted[sorted.length - 1];
  if (!latest) return 0;
  let n = 0;
  const d = new Date(`${latest}T12:00:00`);
  while (set.has(isoDate(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
