import { doc, getDoc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';

import { isoDay } from '@/lib/dates';
import { db } from '@/lib/firebase';

import type { Subscribe } from './useLive';
import type { DayLogDoc, LogEntry } from './types';

/**
 * Today's running log. Each confirmed chat note is merged in (water, cigarettes, drinks and exercise
 * add up; steps keep the highest count; sleep is replaced), and closing the day sends the sum to
 * the score engine (services/health.ts closeDay).
 */

const logDoc = (uid: string, date: string) => doc(db, 'users', uid, 'logs', date);

const add = (a?: number, b?: number) => (a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0));

export function mergeEntries(a: LogEntry, b: LogEntry): LogEntry {
  const out: LogEntry = {
    waterMl: add(a.waterMl, b.waterMl),
    cigarettes: add(a.cigarettes, b.cigarettes),
    hookahSessions: add(a.hookahSessions, b.hookahSessions),
    alcoholDrinks: add(a.alcoholDrinks, b.alcoholDrinks),
    exerciseMinutes: add(a.exerciseMinutes, b.exerciseMinutes),
    steps: a.steps === undefined && b.steps === undefined ? undefined : Math.max(a.steps ?? 0, b.steps ?? 0),
    sleep: b.sleep ?? a.sleep,
  };
  for (const k of Object.keys(out) as (keyof LogEntry)[]) if (out[k] === undefined) delete out[k];
  return out;
}

/** True when the entry says nothing. */
export const isEmptyEntry = (e: LogEntry) => Object.values(e).every((v) => v === undefined);

export const watchDayLog =
  (uid: string, date = isoDay()): Subscribe<LogEntry> =>
  (onData, onError) =>
    onSnapshot(logDoc(uid, date), (s) => onData(((s.data() as DayLogDoc | undefined)?.entry ?? {}) as LogEntry), onError);

export async function getDayLog(uid: string, date = isoDay()): Promise<LogEntry> {
  const s = await getDoc(logDoc(uid, date));
  return ((s.data() as DayLogDoc | undefined)?.entry ?? {}) as LogEntry;
}

/**
 * The daily log form (app/log.tsx): `set` replaces those fields as typed, `clear` removes fields that
 * were emptied, and the rest (exercise from an older chat note) stays. Returns the new log.
 */
export async function setDayLogFields(uid: string, set: LogEntry, clear: readonly (keyof LogEntry)[], date = isoDay()): Promise<LogEntry> {
  const ref = logDoc(uid, date);
  return runTransaction(db, async (tx) => {
    const current = ((await tx.get(ref)).data() as DayLogDoc | undefined)?.entry ?? {};
    const next: LogEntry = { ...current, ...set };
    for (const k of clear) delete next[k];
    for (const k of Object.keys(next) as (keyof LogEntry)[]) if (next[k] === undefined) delete next[k];
    tx.set(ref, { date, entry: next, updatedAt: serverTimestamp() });
    return next;
  });
}

/** Adds a confirmed note to today's log and returns the new total. */
export async function addToDayLog(uid: string, entry: LogEntry, date = isoDay()): Promise<LogEntry> {
  const ref = logDoc(uid, date);
  return runTransaction(db, async (tx) => {
    const current = ((await tx.get(ref)).data() as DayLogDoc | undefined)?.entry ?? {};
    const merged = mergeEntries(current, entry);
    tx.set(ref, { date, entry: merged, updatedAt: serverTimestamp() });
    return merged;
  });
}
