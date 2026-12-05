import { hm } from './format.ts';
import { labGauss, lcg } from './rng.ts';
import type { Rng } from './rng.ts';
import { avg, clamp } from './stats.ts';

/**
 * The lab: caffeine kinetics, the two-process sleep model, alertness and recovery,
 * simulated in 5-minute steps. Ported from demo/index.html; sources in `sources.ts`.
 */

/** Body weight, kg. */
export const WT = 62;
/** One-compartment oral caffeine: absorption rate (1/h) and volume of distribution (L/kg). */
export const PK = { ka: 4, vd: 0.6 } as const;
/** Two-process model: rise and decay time constants (h), thresholds, circadian amplitude, phase. */
export const BP = { tr: 18.2, td: 4.2, H0: 0.67, L0: 0.17, a: 0.12, phi: 12 } as const;
/** Caffeine's pull on sleep pressure per mg/L, sleep need (h), focus line, time step (h). */
export const KC = 0.011,
  NEED = 7.5,
  FL = 0.325,
  DT = 5 / 60;

/** One day's habits. Clock times are hours since midnight; 24.55 is 00:33. */
export interface DayPlan {
  cups: number;
  /** Caffeine per cup, mg. */
  mg: number;
  /** Last cup. */
  last: number;
  screen: number;
  bed: number;
  wake: number;
  /** Morning daylight, minutes. */
  light: number;
  /** Exercise sessions per week. */
  ex: number;
  /** Personal caffeine half-life, hours. */
  th: number;
}

/** Ece's own 30-night average: the "current" arm. */
export const ECE_CURRENT: DayPlan = { cups: 2, mg: 95, last: 17.2, screen: 24.55, bed: 24.8, wake: 7.5, light: 5, ex: 1, th: 5 };
/** The demo's suggested changes: the "changed" arm's starting point. */
export const SUGGESTED: DayPlan = { cups: 2, mg: 95, last: 14, screen: 23, bed: 23.5, wake: 7.5, light: 20, ex: 3, th: 5 };

export interface PlanControl {
  key: keyof DayPlan;
  label: string;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
}

/** Lab sliders, grouped as on the demo page. */
export const PLAN_CONTROLS: readonly { group: string; controls: PlanControl[] }[] = [
  {
    group: 'Caffeine',
    controls: [
      { key: 'cups', label: 'Cups per day', min: 1, max: 4, step: 1, format: (v) => v + (v > 1 ? ' cups' : ' cup') },
      { key: 'mg', label: 'Caffeine per cup', min: 40, max: 200, step: 5, format: (v) => v + ' mg' },
      { key: 'last', label: 'Last cup', min: 10, max: 21, step: 0.25, format: hm },
      { key: 'th', label: 'Your caffeine half-life', min: 2, max: 10, step: 0.5, format: (v) => v + ' h' },
    ],
  },
  {
    group: 'Light and screens',
    controls: [
      { key: 'screen', label: 'Screens off', min: 21, max: 26, step: 0.25, format: hm },
      { key: 'light', label: 'Morning daylight', min: 0, max: 60, step: 5, format: (v) => v + ' min' },
    ],
  },
  {
    group: 'Sleep',
    controls: [
      { key: 'bed', label: 'Lights out', min: 21.5, max: 26, step: 0.25, format: hm },
      { key: 'wake', label: 'Alarm', min: 5.5, max: 9.5, step: 0.25, format: hm },
    ],
  },
  {
    group: 'Activity',
    controls: [{ key: 'ex', label: 'Exercise sessions per week', min: 0, max: 7, step: 1, format: (v) => v + '×' }],
  },
];

export interface Dose {
  t: number;
  mg: number;
}

/** Cups spread from 09:00 to the last cup; jitter j moves only the last one. */
export function doses(p: DayPlan, day: number, j: number): Dose[] {
  const n = p.cups,
    out: Dose[] = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? p.last : 9 + (p.last - 9) * i / (n - 1);
    out.push({ t: day * 24 + t + (i === n - 1 ? j : 0), mg: p.mg });
  }
  return out;
}

/** Caffeine concentration (mg/L) at time t: one-compartment oral model, summed over doses. */
export function conc(t: number, D: readonly Dose[], th: number): number {
  const ke = Math.LN2 / th;
  let c = 0;
  for (const d of D) {
    const u = t - d.t;
    if (u > 0) c += d.mg / (PK.vd * WT) * PK.ka / (PK.ka - ke) * (Math.exp(-ke * u) - Math.exp(-PK.ka * u));
  }
  return c;
}

/** Body-clock phase: evening screens delay it, morning daylight advances it. */
export const phase = (p: DayPlan): number => BP.phi + Math.min(1.5, 0.3 * Math.max(0, p.screen - 21)) - Math.min(1, 0.5 * p.light / 30);

/** Process C, the circadian wave. */
export const circadian = (t: number, ph: number): number => Math.sin(2 * Math.PI * (t - ph) / 24);

export interface SleepNight {
  bed: number;
  /** Sleep onset. */
  on: number;
  /** Caffeine still in the body at lights out, mg. */
  mgBed: number;
  /** Sleep latency, hours. */
  lat: number;
  wake: number;
  /** Total sleep time, hours. */
  tst: number;
  /** Focus-ready hours during the preceding day. */
  focus: number;
}

/** [t, effective S, H, L, caffeine mg/L, alertness or null while asleep, asleep] */
export type TracePoint = [number, number, number, number, number, number | null, 0 | 1];

/** Runs the two-process model for `days` days. With `r`, bedtime and the last cup jitter night to night. */
export function simDays(p: DayPlan, days: number, r: Rng | null): { n: SleepNight[]; tr: TracePoint[] } {
  const ph = phase(p),
    out: SleepNight[] = [],
    tr: TracePoint[] = [];
  let S0 = 0.3,
    t = p.wake,
    D: Dose[] = [],
    asleep = false,
    on = 0,
    wk = p.wake,
    k = 0,
    bed = p.bed,
    ft = 0;
  const plan = (day: number) => {
    const jb = r ? labGauss(r) * 0.4 : 0,
      jc = r ? labGauss(r) * 0.35 : 0;
    bed = day * 24 + p.bed + jb;
    D = D.concat(doses(p, day, jc)).filter((d) => d.t > day * 24 - 30);
  };
  plan(0);
  let rec = {} as SleepNight;
  while (k < days) {
    const c = conc(t, D, p.th),
      H = BP.H0 + BP.a * circadian(t, ph),
      L = BP.L0 + BP.a * circadian(t, ph),
      Se = S0 - KC * c;
    if (!asleep) {
      const al = (H - Se) - 0.12 * Math.exp(-(t - wk) / 0.6);
      if (t >= wk) ft += clamp((al - 0.25) / 0.15, 0, 1) * DT;
      if (k === days - 1) tr.push([t, Se, H, L, c, al, 0]);
      S0 += (1 - S0) * (1 - Math.exp(-DT / BP.tr)) * (1 + 0.04 * p.ex / 7 * 3);
      if (t >= bed && (Se >= H || t >= bed + 3)) {
        asleep = true;
        on = Math.max(t, bed + 1 / 6);
        rec = { bed, on, mgBed: conc(bed, D, p.th) * PK.vd * WT, lat: on - bed } as SleepNight;
      }
    } else {
      if (k === days - 1) tr.push([t, Se, H, L, c, null, 1]);
      S0 *= Math.exp(-DT / BP.td);
      const alarm = (k + 1) * 24 + p.wake;
      if (t >= alarm || (S0 <= L && t > on + 5)) {
        asleep = false;
        wk = t;
        rec.wake = t;
        rec.tst = t - on;
        rec.focus = ft;
        out.push(rec);
        ft = 0;
        k++;
        if (k < days) plan(k);
      }
    }
    t += DT;
  }
  return { n: out, tr };
}

export interface ArmDay extends SleepNight {
  /** Rolling sleep debt, hours. */
  debt: number;
  /** Resting heart rate, bpm, and HRV (RMSSD), ms. */
  rhr: number;
  hrv: number;
}

/** 14 days of one arm (16 simulated, the first 2 dropped as warm-up), with recovery markers. */
export function arm(p: DayPlan, r: Rng | null): ArmDay[] {
  const res = simDays(p, 16, r).n.slice(2);
  let debt = 0;
  return res.map((d) => {
    const tst = d.tst + (r ? labGauss(r) * 0.6 : 0);
    debt = Math.max(0, debt * 0.8 + (NEED - tst));
    return {
      ...d,
      tst,
      debt,
      rhr: 60.5 + 0.55 * debt - 0.5 * p.ex + (r ? labGauss(r) * 0.8 : 0),
      hrv: 52 - 1.7 * debt + 1.6 * p.ex + (r ? labGauss(r) * 2.5 : 0),
    };
  });
}

export interface LabRun {
  /** Night 4 of the deterministic runs, current (A) and changed (B). */
  A: SleepNight;
  B: SleepNight;
  traceA: TracePoint[];
  traceB: TracePoint[];
  /** 14-day experiment arms with nightly noise (X) and without (E). */
  XA: ArmDay[];
  XB: ArmDay[];
  EA: ArmDay[];
  EB: ArmDay[];
}

/** Both arms of the lab. `seed` drives the experiment's noise; the demo starts at 13. */
export function runLab(cur: DayPlan, chg: DayPlan, seed = 13): LabRun {
  const RA = simDays(cur, 4, null),
    RB = simDays(chg, 4, null);
  return {
    A: RA.n[3],
    B: RB.n[3],
    traceA: RA.tr,
    traceB: RB.tr,
    XA: arm(cur, lcg(seed * 7919 + 1)),
    XB: arm(chg, lcg(seed * 104729 + 3)),
    EA: arm(cur, null),
    EB: arm(chg, null),
  };
}

export interface LabKpis {
  onNow: number;
  onChanged: number;
  sleepNow: number;
  sleepChanged: number;
  mgNow: number;
  mgChanged: number;
  debtNow: number;
  debtChanged: number;
  focusNow: number;
  focusChanged: number;
}

export function labKpis(run: LabRun): LabKpis {
  const { A, B, EA, EB } = run;
  return {
    onNow: A.on,
    onChanged: B.on,
    sleepNow: avg(EA.map((d) => d.tst)),
    sleepChanged: avg(EB.map((d) => d.tst)),
    mgNow: A.mgBed,
    mgChanged: B.mgBed,
    debtNow: EA[EA.length - 1].debt,
    debtChanged: EB[EB.length - 1].debt,
    focusNow: avg(EA.map((d) => d.focus)),
    focusChanged: avg(EB.map((d) => d.focus)),
  };
}

/** Caffeine in the body (mg) over one day, for the lab's first chart. */
export function caffeineCurve(p: DayPlan, from = 6, to = 30, step = 0.25): [number, number][] {
  const D = doses(p, 0, 0),
    pts: [number, number][] = [];
  for (let i = 0; from + i * step <= to; i++) {
    const t = from + i * step;
    pts.push([t, conc(t, D, p.th) * PK.vd * WT]);
  }
  return pts;
}
