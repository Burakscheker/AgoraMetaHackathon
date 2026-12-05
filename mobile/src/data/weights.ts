import { collection, doc, getDoc, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

import { daysAgo, isoDay } from '@/lib/dates';
import { db } from '@/lib/firebase';

import type { Subscribe } from './useLive';
import { withId } from './types';
import type { WeightDoc, WithId } from './types';

const weightsCol = (uid: string) => collection(db, 'users', uid, 'weights');

/**
 * One weight per day. The survey's body weight follows it, so the next closed day is scored with
 * the current weight.
 */
export async function logWeight(uid: string, kg: number, date = isoDay()): Promise<void> {
  const rounded = Math.round(kg * 10) / 10;
  await setDoc(doc(weightsCol(uid), date), { date, kg: rounded, createdAt: serverTimestamp() });
  const setup = doc(db, 'users', uid, 'settings', 'health');
  if ((await getDoc(setup)).exists()) await updateDoc(setup, { 'body.weightKg': rounded });
}

/** Weights of the last `days` days, oldest first. */
export const watchWeights =
  (uid: string, days = 90): Subscribe<WithId<WeightDoc>[]> =>
  (onData, onError) =>
    onSnapshot(
      query(weightsCol(uid), where('date', '>=', daysAgo(days - 1)), orderBy('date', 'asc')),
      (s) => onData(s.docs.map((d) => withId<WeightDoc>(d))),
      onError,
    );
