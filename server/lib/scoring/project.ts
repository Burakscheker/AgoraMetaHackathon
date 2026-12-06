import { dayScore } from "./day.ts";
import type { DayContext, DayInput, ScoringConfig, Targets } from "./types.ts";
import { nextScore } from "./update.ts";

/**
 * Score projection, "what if you went on like this": the engine's own daily update run forward over
 * days drawn from the person's last closed days, many times, side by side with the same days under one
 * change of habit. Not a health forecast: it shows where this score goes if the recent days repeat.
 *
 * Both futures draw the same days in the same order, so the gap between them is the change alone,
 * not luck. The spread comes from how much the person's days differ from each other.
 */

export const LEVERS = ["sleep", "steps", "water", "smoke_less", "no_alcohol"] as const;
export type Lever = (typeof LEVERS)[number];

export const HORIZONS = [30, 90, 365] as const;
export type Horizon = (typeof HORIZONS)[number];

/** Quantiles kept at each point: 10th, 25th, 50th, 75th and 90th percentile. */
export type Quantiles = [number, number, number, number, number];

export interface Projection {
  /** Days from today of each point; the first is today. */
  days: number[];
  now: Quantiles[];
  changed: Quantiles[];
  /** Mean day score over the drawn days, without and with the change. */
  dayMean: { now: number; changed: number };
  /** Changed minus current score at the horizon, path by path: the gain from the change alone. */
  gain: Quantiles;
  /** How much the change asks for, per day, from the days that logged it; null when none did. */
  effect: Effect | null;
}

/**
 * The change itself in the person's own units, averaged over the days that logged the habit:
 * hours of sleep, steps or ml of water added, cigarettes or drinks dropped.
 * A day that did not log it is left out: the score treats it as neutral, so it says nothing here.
 */
export interface Effect {
  perDay: number;
  loggedDays: number;
}

export function leverEffect(days: readonly DayInput[], lever: Lever, targets: Targets): Effect | null {
  const amount = (d: DayInput): number | null => {
    const c = applyLever(d, lever, targets);
    switch (lever) {
      case "sleep":
        return d.sleep ? (c.sleep?.hours ?? 0) - d.sleep.hours : null;
      case "steps":
        return d.activity?.steps !== undefined ? (c.activity?.steps ?? 0) - d.activity.steps : null;
      case "water":
        return d.waterMl !== undefined ? (c.waterMl ?? 0) - d.waterMl : null;
      case "smoke_less":
        return d.tobacco ? d.tobacco.cigarettes - (c.tobacco?.cigarettes ?? 0) : null;
      case "no_alcohol":
        // The day carries the last 7 days' drinks; a seventh of them per day.
        return d.alcohol ? d.alcohol.drinksLast7Days / 7 : null;
    }
  };
  const logged = days.map(amount).filter((v): v is number => v !== null);
  if (logged.length === 0) return null;
  return { perDay: Math.round((logged.reduce((a, b) => a + b, 0) / logged.length) * 100) / 100, loggedDays: logged.length };
}

const SLEEP_HOURS = 7.5;

/** The same day with the one change made; a day that already meets it stays as it was. */
export function applyLever(day: DayInput, lever: Lever, targets: Targets): DayInput {
  switch (lever) {
    case "sleep":
      return { ...day, sleep: { hours: Math.max(day.sleep?.hours ?? 0, SLEEP_HOURS), bedtimeDeviationH: Math.min(day.sleep?.bedtimeDeviationH ?? 0, 0.25) } };
    case "steps":
      return {
        ...day,
        activity: {
          steps: Math.max(day.activity?.steps ?? 0, targets.steps),
          exerciseMinutes: Math.max(day.activity?.exerciseMinutes ?? 0, targets.exerciseMinutes),
        },
      };
    case "water":
      return { ...day, waterMl: Math.max(day.waterMl ?? 0, targets.waterMl) };
    case "smoke_less":
      // Half of what was smoked; a day with no tobacco logged keeps its neutral value.
      return day.tobacco
        ? { ...day, tobacco: { cigarettes: Math.floor(day.tobacco.cigarettes / 2), hookahSessions: Math.floor(day.tobacco.hookahSessions / 2) } }
        : day;
    case "no_alcohol":
      return { ...day, alcohol: { drinksLast7Days: 0 } };
  }
}

/** Park–Miller: the same inputs give the same picture on every request. */
function random(seed: number): () => number {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function quantiles(values: number[]): Quantiles {
  const s = [...values].sort((a, b) => a - b);
  const at = (p: number) => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))];
  return [at(0.1), at(0.25), at(0.5), at(0.75), at(0.9)].map((v) => Math.round(v * 10) / 10) as Quantiles;
}

export function project(
  opts: { currentScore: number; days: readonly DayInput[]; ctx: Omit<DayContext, "currentScore">; lever: Lever; horizon: number; paths?: number; points?: number; seed?: number },
  cfg: ScoringConfig,
): Projection {
  const { days, ctx, horizon } = opts;
  if (days.length === 0) throw new Error("project() needs at least one day");
  const paths = opts.paths ?? 300;
  const points = Math.min(opts.points ?? 30, horizon);
  const changedDays = days.map((d) => applyLever(d, opts.lever, ctx.targets));
  const marks = new Set(Array.from({ length: points + 1 }, (_, i) => Math.round((i * horizon) / points)));
  const at = [...marks].sort((a, b) => a - b);
  const now: number[][] = at.map(() => []);
  const changed: number[][] = at.map(() => []);
  const gain: number[] = [];
  const rand = random(opts.seed ?? 20261206);
  let sumNow = 0;
  let sumChanged = 0;

  for (let p = 0; p < paths; p++) {
    let a = opts.currentScore;
    let b = opts.currentScore;
    let mark = 0;
    for (let t = 0; t <= horizon; t++) {
      if (at[mark] === t) {
        now[mark].push(a);
        changed[mark].push(b);
        mark++;
      }
      if (t === horizon) {
        gain.push(b - a);
        break;
      }
      const k = Math.floor(rand() * days.length);
      const dayA = dayScore(days[k], { ...ctx, currentScore: a }, cfg).total;
      const dayB = dayScore(changedDays[k], { ...ctx, currentScore: b }, cfg).total;
      sumNow += dayA;
      sumChanged += dayB;
      a = nextScore(a, dayA, cfg);
      b = nextScore(b, dayB, cfg);
    }
  }
  const steps = paths * horizon;
  return {
    days: at,
    now: now.map(quantiles),
    changed: changed.map(quantiles),
    dayMean: { now: Math.round((sumNow / steps) * 10) / 10, changed: Math.round((sumChanged / steps) * 10) / 10 },
    gain: quantiles(gain),
    effect: leverEffect(days, opts.lever, ctx.targets),
  };
}
