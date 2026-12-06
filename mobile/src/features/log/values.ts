import type { LogEntry } from '@/data/types';

/**
 * The daily log form's values. Clock times are hours: a bedtime counts from the previous midnight
 * (23.5 is 23:30, 24.5 is 00:30, as LogEntry.sleep.bedtime), a wake time from midnight (7.5 is 07:30).
 */

export const BEDTIME = { min: 20, max: 28, initial: 23.5 };
export const WAKE = { min: 4, max: 13, initial: 7.5 };
export const WATER_STEP_ML = 250;
export const MAX_WATER_ML = 6000;
export const MAX_STEPS = 100_000;
export const MAX_COUNT = 60;

/** What the form holds; null is "not entered", which the score counts as neutral. */
export interface LogDraft {
  sleep: { bedtime: number; wake: number } | null;
  waterMl: number | null;
  /** As typed, digits only. */
  steps: string;
  cigarettes: number | null;
  hookahSessions: number | null;
  alcoholDrinks: number | null;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const quarter = (h: number) => Math.round(h * 4) / 4;

/** Hours asleep from bedtime to wake time, in quarter hours. */
export function sleepHours(bedtime: number, wake: number): number {
  return quarter(clamp(wake + 24 - bedtime, 0, 16));
}

/** The form for today's log: what is already there, else empty. */
export function draftOf(e: LogEntry): LogDraft {
  const bedtime = clamp(quarter(e.sleep?.bedtime ?? BEDTIME.initial), BEDTIME.min, BEDTIME.max);
  return {
    sleep: e.sleep ? { bedtime, wake: clamp(quarter(bedtime + e.sleep.hours - 24), WAKE.min, WAKE.max) } : null,
    waterMl: e.waterMl ?? null,
    steps: e.steps === undefined ? '' : String(e.steps),
    cigarettes: e.cigarettes ?? null,
    hookahSessions: e.hookahSessions ?? null,
    alcoholDrinks: e.alcoholDrinks ?? null,
  };
}

/** Typed steps as a count, or null when empty or out of range. */
export function parseSteps(text: string): number | null {
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  return n <= MAX_STEPS ? n : null;
}

/** The form as fields to write and fields to remove (entered before, emptied now). */
export function entryOf(d: LogDraft, before: LogEntry): { set: LogEntry; clear: (keyof LogEntry)[] } {
  const set: LogEntry = {};
  if (d.sleep) set.sleep = { hours: sleepHours(d.sleep.bedtime, d.sleep.wake), bedtime: d.sleep.bedtime };
  if (d.waterMl !== null) set.waterMl = d.waterMl;
  const steps = parseSteps(d.steps);
  if (steps !== null) set.steps = steps;
  if (d.cigarettes !== null) set.cigarettes = d.cigarettes;
  if (d.hookahSessions !== null) set.hookahSessions = d.hookahSessions;
  if (d.alcoholDrinks !== null) set.alcoholDrinks = d.alcoholDrinks;
  const fields: (keyof LogEntry)[] = ['sleep', 'waterMl', 'steps', 'cigarettes', 'hookahSessions', 'alcoholDrinks'];
  const clear = fields.filter((k) => before[k] !== undefined && set[k] === undefined);
  return { set, clear };
}
