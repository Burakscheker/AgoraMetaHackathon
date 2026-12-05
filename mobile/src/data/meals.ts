import { addDoc, collection, onSnapshot, orderBy, query, serverTimestamp, Timestamp, where } from 'firebase/firestore';

import { db } from '@/lib/firebase';

import type { Subscribe } from './useLive';
import { withId } from './types';
import type { MealDoc, WithId } from './types';

const mealsCol = (uid: string) => collection(db, 'users', uid, 'meals');

export async function saveMeal(uid: string, meal: Omit<MealDoc, 'createdAt'>): Promise<void> {
  await addDoc(mealsCol(uid), { ...meal, createdAt: serverTimestamp() });
}

/** Today's meals, newest first. */
export const watchTodayMeals =
  (uid: string): Subscribe<WithId<MealDoc>[]> =>
  (onData, onError) => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return onSnapshot(
      query(mealsCol(uid), where('createdAt', '>=', Timestamp.fromDate(start)), orderBy('createdAt', 'desc')),
      (s) => onData(s.docs.map((d) => withId<MealDoc>(d))),
      onError,
    );
  };
