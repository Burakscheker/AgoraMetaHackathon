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

/** Meals of the last `days` days including today, oldest first: the calorie trend and the quick-add list. */
export const watchMealsSince =
  (uid: string, days: number): Subscribe<WithId<MealDoc>[]> =>
  (onData, onError) => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (days - 1));
    return onSnapshot(
      query(mealsCol(uid), where('createdAt', '>=', Timestamp.fromDate(start)), orderBy('createdAt', 'asc')),
      (s) => onData(s.docs.map((d) => withId<MealDoc>(d))),
      onError,
    );
  };

/** Local yyyy-mm-dd of a meal (pending writes count as now). */
export function mealDate(m: Pick<MealDoc, 'createdAt'>): string {
  const d = m.createdAt?.toDate?.() ?? new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** kcal per day, keyed yyyy-mm-dd. */
export function kcalByDay(meals: readonly Pick<MealDoc, 'createdAt' | 'totalKcal'>[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of meals) out.set(mealDate(m), (out.get(mealDate(m)) ?? 0) + m.totalKcal);
  return out;
}
