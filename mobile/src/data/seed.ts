import { doc, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';

import { db } from '@/lib/firebase';
import { apiPost, SERVER_URL } from '@/services/api';
import { startHealthScore } from '@/services/health';

import { isoDate } from './nights';
import type { BodyInput, DayInput, SurveyAnswers, TobaccoInput } from './types';

/**
 * Fills a demo account so every screen has data on stage: Ece, 26, cutting down on smoking.
 * Two weeks of nights and closed days, each scored by the server's engine, so the home screen
 * opens with a real score and trend. Today stays open for a live check-in.
 */

const BODY: BodyInput = { heightCm: 168, weightKg: 63, age: 26, sex: 'female' };
const TOBACCO: TobaccoInput = { cigarettes: { kind: 'current', perDay: 8 }, hookahPerWeek: 1, eCigarette: false, passive: false };
const SURVEY: SurveyAnswers = { activity: 2, sleep: 1, diet: 2, alcohol: 3, stress: 1, sugaryDrinks: 2 };
const DAYS = 14;

/** Small deterministic generator, so every demo account gets the same two weeks. */
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const dateAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoDate(d);
};

export async function seedDemoPersona(uid: string): Promise<void> {
  const r = rng(20261205);
  // Day i: 0 = two weeks ago … DAYS-1 = yesterday. Habits improve slowly: fewer cigarettes, more steps.
  const plan = [...Array(DAYS)].map((_, i) => {
    const p = i / (DAYS - 1);
    const bedtime = 24.2 - 0.6 * p + (r() - 0.5) * 1.2;
    return {
      date: dateAgo(DAYS - i),
      bedtime,
      sleep: Math.min(8.6, Math.max(5.2, 6.2 + 1.2 * p + (r() - 0.5) * 1.1)),
      steps: Math.round(4500 + 5000 * p + (r() - 0.5) * 2500),
      water: Math.round((1300 + 900 * p + (r() - 0.5) * 500) / 50) * 50,
      cigarettes: Math.max(0, Math.round(8 - 6 * p + (r() - 0.5) * 2)),
      drinks: r() < 0.15 ? 2 : 0,
    };
  });

  const batch = writeBatch(db);
  for (const d of plan) {
    batch.set(doc(db, 'users', uid, 'nights', d.date), {
      date: d.date,
      lastCaffeine: 16 + r() * 2,
      screenOff: d.bedtime - 0.3,
      bedtime: d.bedtime,
      sleepHours: d.sleep,
      focusHours: 2 + d.sleep / 3,
      energy: Math.round(30 + d.sleep * 6),
      source: 'demo',
      createdAt: serverTimestamp(),
    });
  }
  await batch.commit();

  // Without the server there is no engine to score with: the account keeps its nights only.
  if (!SERVER_URL) return;

  let score = await startHealthScore(uid, { body: BODY, tobacco: TOBACCO, survey: SURVEY });
  const usual = plan.reduce((s, d) => s + d.bedtime, 0) / plan.length;
  const days = writeBatch(db);
  for (let i = 0; i < plan.length; i++) {
    const d = plan[i];
    const drinksLast7Days = plan.slice(Math.max(0, i - 6), i + 1).reduce((s, x) => s + x.drinks, 0);
    const input: DayInput = {
      sleep: { hours: d.sleep, bedtimeDeviationH: Math.abs(d.bedtime - usual) },
      activity: { steps: d.steps },
      tobacco: { cigarettes: d.cigarettes, hookahSessions: i % 6 === 5 ? 1 : 0 },
      waterMl: d.water,
      alcohol: { drinksLast7Days },
    };
    const res = await apiPost<{ dayScore: number; score: number; items: Record<string, number | null> }>('/score/day', {
      currentScore: score,
      body: BODY,
      tobaccoBaselinePerDay: 8,
      day: input,
    });
    days.set(doc(db, 'users', uid, 'days', d.date), {
      date: d.date,
      input,
      alcoholDrinks: d.drinks,
      dayScore: res.dayScore,
      items: res.items,
      scoreBefore: score,
      scoreAfter: res.score,
      createdAt: serverTimestamp(),
    });
    score = res.score;
  }
  await days.commit();
  await updateDoc(doc(db, 'users', uid), { healthScore: score, scoreDate: plan[plan.length - 1].date });
}
