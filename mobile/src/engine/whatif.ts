import { fx, hm } from './format.ts';
import type { Night } from './persona.ts';
import { lcg, normal } from './rng.ts';
import { avg, clamp, ols, pct, posterior, sdPop } from './stats.ts';
import type { OlsFit, Posterior } from './stats.ts';

/**
 * The overview simulation: "what if I repeated today, with one change, for N days?"
 * A personal regression on logged nights updates literature priors, then 400 posterior
 * draws are projected forward with drifting adherence. Ported from demo/index.html.
 */

/** Literature priors per effect. Demo values; the evidence agent will bring sourced ones. */
export const PRIORS = {
  c: { mu: -0.1, s0: 0.06, label: 'Caffeine', unit: 'h sleep / h' },
  s: { mu: -0.07, s0: 0.05, label: 'Screen', unit: 'h sleep / h' },
  d: { mu: -0.2, s0: 0.15, label: 'Bedtime spread', unit: 'h sleep / h' },
  Es: { mu: 8, s0: 3, label: 'Energy per hour of sleep', unit: 'points / h' },
  Ed: { mu: -5, s0: 3, label: 'Energy per hour of bedtime drift', unit: 'points / h' },
  F: { mu: 0.5, s0: 0.2, label: 'Focus per hour of sleep', unit: 'h / h' },
} as const;
export type Effect = keyof typeof PRIORS;

/** With fewer nights the personal regression is not trusted. */
export const MIN_NIGHTS = 8;

export interface Baseline {
  /** Average last caffeine, screens off and lights out (clock hours). */
  c: number;
  s: number;
  b: number;
  /** Bedtime spread, population sd in hours. */
  sd: number;
  sl: number;
  fo: number;
  en: number;
}

export interface PersonalModel {
  nights: number;
  fits: { fS: OlsFit; fE: OlsFit; fF: OlsFit };
  P: Record<Effect, Posterior>;
  base: Baseline;
}

export function fitPersonal(nights: readonly Night[]): PersonalModel {
  if (nights.length < MIN_NIGHTS) throw new Error(`Need at least ${MIN_NIGHTS} nights, got ${nights.length}.`);
  const mb = avg(nights.map((d) => d.b));
  const dev = nights.map((d) => Math.abs(d.b - mb));
  const fS = ols(
    nights.map((d, i) => [d.c, d.s, dev[i]]),
    nights.map((d) => d.sl),
  );
  const fE = ols(
    nights.map((d, i) => [d.sl, dev[i]]),
    nights.map((d) => d.en),
  );
  const fF = ols(
    nights.map((d) => [d.sl]),
    nights.map((d) => d.fo),
  );
  const p = (k: Effect, f: OlsFit, j: number) => posterior(PRIORS[k].mu, PRIORS[k].s0, f.b[j], f.se[j]);
  return {
    nights: nights.length,
    fits: { fS, fE, fF },
    P: { c: p('c', fS, 1), s: p('s', fS, 2), d: p('d', fS, 3), Es: p('Es', fE, 1), Ed: p('Ed', fE, 2), F: p('F', fF, 1) },
    base: {
      c: avg(nights.map((d) => d.c)),
      s: avg(nights.map((d) => d.s)),
      b: mb,
      sd: sdPop(nights.map((d) => d.b)),
      sl: avg(nights.map((d) => d.sl)),
      fo: avg(nights.map((d) => d.fo)),
      en: avg(nights.map((d) => d.en)),
    },
  };
}

export type Horizon = 14 | 365 | 3650;
export const HORIZONS: readonly { days: Horizon; label: string }[] = [
  { days: 14, label: '2 weeks' },
  { days: 365, label: '1 year' },
  { days: 3650, label: '10 years' },
];

export type Metric = 'sl' | 'fo' | 'en';
export const METRICS: readonly { key: Metric; label: string }[] = [
  { key: 'sl', label: 'Sleep' },
  { key: 'fo', label: 'Focus' },
  { key: 'en', label: 'Energy' },
];

/** The change being tested: last caffeine, screens off, bedtime spread (± hours), horizon in days. */
export interface Lever {
  c: number;
  s: number;
  r: number;
  h: Horizon;
}

export const LEVER_RANGES = {
  c: { label: 'Last caffeine', min: 12, max: 21, step: 0.5 },
  s: { label: 'Screens off', min: 21, max: 26, step: 0.25 },
  r: { label: 'Bedtime spread', min: 0.2, max: 1.4, step: 0.05 },
} as const;

export const defaultLever = (m: PersonalModel): Lever => ({ c: 14, s: 23, r: m.base.sd, h: 3650 });

export const CHIPS = ['Stop caffeine at 14:00?', 'Screens off at 23:00?', 'Same bedtime every night?', 'Repeat today for 10 years?'];

/** p10, p25, p50, p75, p90 */
export type Quantiles = [number, number, number, number, number];

export interface WhatIfRun {
  lever: Lever;
  /** Days from today, 48 points across the horizon. */
  ts: number[];
  /** Outcome bands per timeline: current you (now) and changed you (neu). */
  out: Record<'now' | 'neu', Record<Metric, Quantiles[]>>;
  /** Steady-state change per night, one value per posterior draw. */
  ss: Record<Metric, number[]>;
  /** Cumulative extra sleep and workday focus hours over the horizon, per draw. */
  cum: number[];
  cumF: number[];
}

export function simulateWhatIf(m: PersonalModel, lever: Lever, seed = 777): WhatIfRun {
  const { P, base } = m;
  const S = lever;
  const R = lcg(seed);
  const N = () => normal(R);
  const T = S.h,
    K = 48,
    ts = [...Array(K)].map((_, i) => (i / (K - 1)) * T),
    M = 400;
  const cum: number[] = [],
    cumF: number[] = [],
    ss: Record<Metric, number[]> = { sl: [], fo: [], en: [] };
  const draws: { bEs: number; bEd: number; bF: number; a: number; z: number; full: number; dv: number }[] = [];
  for (let k = 0; k < M; k++) {
    const b = (e: Effect) => P[e].m + P[e].s * N();
    const bc = b('c'),
      bs = b('s'),
      bd = b('d'),
      bEs = b('Es'),
      bEd = b('Ed'),
      bF = b('F');
    const a = 0.65 + 0.35 * R(),
      z = N();
    const dv = 0.8 * (S.r - base.sd);
    const full = bc * (S.c - base.c) + bs * (S.s - base.s) + bd * dv;
    draws.push({ bEs, bEd, bF, a, z, full, dv });
    ss.sl.push(full * a);
    ss.fo.push(bF * full * a);
    ss.en.push((bEs * full + bEd * dv) * a);
    let cs = 0,
      cf = 0;
    for (let i = 1; i < K; i++) {
      const t = ts[i],
        w = ts[i] - ts[i - 1],
        ad = clamp(a + z * 0.12 * Math.sqrt(t / 365), 0, 1.1) * (1 - Math.exp(-t / 5));
      cs += full * ad * w;
      cf += bF * full * ad * w * 5 / 7;
    }
    cum.push(cs);
    cumF.push(cf);
  }
  const out = { now: {}, neu: {} } as WhatIfRun['out'];
  for (const tl of ['now', 'neu'] as const)
    for (const mk of ['sl', 'fo', 'en'] as const) {
      const sc = { sl: 1, fo: 0.6, en: 6 }[mk];
      out[tl][mk] = ts.map((t): Quantiles => {
        const vals = draws.map((d) => {
          const ad = tl === 'neu' ? clamp(d.a + d.z * 0.12 * Math.sqrt(t / 365), 0, 1.1) * (1 - Math.exp(-t / 5)) : 0;
          const ds = d.full * ad,
            v = { sl: base.sl + ds, fo: base.fo + d.bF * ds, en: base.en + d.bEs * ds + d.bEd * d.dv * ad }[mk];
          return v + N() * sc * Math.sqrt(0.12 ** 2 + 0.18 ** 2 * t / 365);
        });
        return [pct(vals, 0.1), pct(vals, 0.25), pct(vals, 0.5), pct(vals, 0.75), pct(vals, 0.9)];
      });
    }
  return { lever: { ...S }, ts, out, ss, cum, cumF };
}

export interface WhatIfSummary {
  /** Extra sleep per night in minutes, 80% range, and its median. */
  perNightMin: [number, number];
  medianMin: number;
  /** Total extra sleep over the horizon, floored at 0: days for a year or more, hours otherwise. */
  total: { lo: number; hi: number; unit: 'days' | 'hours' };
  /** Extra focus hours on workdays, floored at 0. */
  focusHours: [number, number];
  /** Energy score change, points out of 100. */
  energy: [number, number];
}

export function summarize(run: WhatIfRun): WhatIfSummary {
  const { ss, cum, cumF, lever } = run;
  const lo = Math.max(0, pct(cum, 0.1)),
    hi = Math.max(0, pct(cum, 0.9));
  return {
    perNightMin: [pct(ss.sl, 0.1) * 60, pct(ss.sl, 0.9) * 60],
    medianMin: pct(ss.sl, 0.5) * 60,
    total: lever.h >= 365 ? { lo: lo / 24, hi: hi / 24, unit: 'days' } : { lo, hi, unit: 'hours' },
    focusHours: [Math.max(0, pct(cumF, 0.1)), Math.max(0, pct(cumF, 0.9))],
    energy: [pct(ss.en, 0.1), pct(ss.en, 0.9)],
  };
}

export interface SleepLevel {
  name: 'Tired' | 'Getting by' | 'Rested' | 'Fully charged';
  /** Filled cells on the 5-cell meter. */
  score: 1 | 2 | 4 | 5;
}

/** The "Future me" card's sleep level from the median projected night. */
export function sleepLevel(m: PersonalModel, run: WhatIfRun): SleepLevel {
  const v = m.base.sl + pct(run.ss.sl, 0.5);
  return v < 6
    ? { name: 'Tired', score: 1 }
    : v < 6.8
      ? { name: 'Getting by', score: 2 }
      : v < 7.4
        ? { name: 'Rested', score: 4 }
        : { name: 'Fully charged', score: 5 };
}

export interface RealityCheck {
  bad: boolean;
  /** The single change that would have helped most that night. */
  best: string;
  key: keyof Omit<Lever, 'h'>;
  g: number;
  s: number;
  /** 80% range of extra sleep (hours) and the matching focus and energy ranges. */
  gl: number;
  gh: number;
  focus: [number, number];
  energy: [number, number];
}

/** "Bad day? Which single change would have mattered most?" */
export function realityCheck(m: PersonalModel, night: Night): RealityCheck {
  const { P } = m;
  const dev = Math.abs(night.b - m.base.b);
  const opts = (
    [
      ['Stopping caffeine at 14:00', 'c', P.c, 14 - night.c],
      ['Screens off at 23:00', 's', P.s, 23 - night.s],
      ['Going to bed at your usual time', 'r', P.d, -dev],
    ] as const
  )
    .map(([n, key, p, dx]) => ({ n, key, g: p.m * dx, s: Math.abs(p.s * dx) }))
    .sort((a, b) => b.g - a.g);
  const best = opts[0],
    gl = Math.max(0, best.g - 1.28 * best.s),
    gh = best.g + 1.28 * best.s;
  const F = P.F.m,
    E = P.Es.m;
  return {
    bad: night.sl < 6,
    best: best.n,
    key: best.key,
    g: best.g,
    s: best.s,
    gl,
    gh,
    focus: [night.fo + F * gl, night.fo + F * gh],
    energy: [Math.min(99, night.en + E * gl), Math.min(100, night.en + E * gh)],
  };
}

/** Applies a reality-check suggestion to the simulation lever, as the demo's "Take this to the simulation". */
export function applySuggestion(lever: Lever, key: RealityCheck['key']): Lever {
  return key === 'c' ? { ...lever, c: 14 } : key === 's' ? { ...lever, s: 23 } : { ...lever, r: 0.25 };
}

/** Which single change gains the most sleep per night (posterior median, minutes). */
export function rankChanges(m: PersonalModel): { label: string; minutes: number }[] {
  const { P, base } = m;
  return (
    [
      ['Last coffee at 14:00', P.c.m * (14 - base.c)],
      ['Screens off at 23:00', P.s.m * (23 - base.s)],
      ['Bedtime within ±15 min', P.d.m * 0.8 * (0.25 - base.sd)],
    ] as const
  )
    .map(([label, g]) => ({ label, minutes: g * 60 }))
    .sort((a, b) => b.minutes - a.minutes);
}

/**
 * Rule-based intake: turns a free-text question into a lever. This is the demo's stand-in for
 * the intake agent; `services/ai.ts` can replace it with Muse Glimmer.
 */
export function parseWhatIf(question: string, current: Lever): Lever {
  const S = { ...current };
  const q = question.toLowerCase();
  const tm = q.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(pm|am)?/);
  let t: number | null = tm ? +tm[1] + (tm[2] ? +tm[2] / 60 : 0) : null;
  if (tm && tm[3] === 'pm' && t !== null && t < 12) t += 12;
  if (/10 years|ten years/.test(q) && tm && tm[1] === '10' && !tm[2] && !tm[3]) t = null;
  if (/caffeine|coffee|tea|espresso|latte|cola/.test(q)) S.c = clamp(t ?? 14, 12, 21);
  else if (/screen|phone|instagram|tiktok|netflix|scroll|laptop/.test(q)) S.s = clamp(t == null ? 23 : t < 12 ? t + 24 : t, 21, 26);
  else if (/bed|sleep at the same|regular|routine|same time/.test(q)) S.r = 0.25;
  if (/10 years?|ten years?|decade/.test(q)) S.h = 3650;
  else if (/year/.test(q)) S.h = 365;
  else if (/week/.test(q)) S.h = 14;
  return S;
}

/** The lever read back as a question: "What if: last coffee at 14:00, screens off at 23:00?" */
export function describeLever(m: PersonalModel, S: Lever): string {
  const q: string[] = [];
  if (Math.abs(S.c - m.base.c) > 0.2) q.push('last coffee at ' + hm(S.c));
  if (Math.abs(S.s - m.base.s) > 0.2) q.push('screens off at ' + hm(S.s));
  if (Math.abs(S.r - m.base.sd) > 0.04) q.push('bedtime within ±' + Math.round(S.r * 60) + ' min');
  return q.length ? 'What if: ' + q.join(', ') + '?' : 'What if I change nothing?';
}

/** The agent trace shown under the result: which agent did what for this question. */
export function agentTrace(m: PersonalModel, S: Lever): [string, string][] {
  const { fits, P, base } = m;
  const ch: string[] = [];
  if (Math.abs(S.c - base.c) > 0.2) ch.push('caffeine ' + hm(base.c) + '→' + hm(S.c));
  if (Math.abs(S.s - base.s) > 0.2) ch.push('screen ' + hm(base.s) + '→' + hm(S.s));
  if (Math.abs(S.r - base.sd) > 0.04) ch.push('spread ±' + Math.round(base.sd * 60) + '→±' + Math.round(S.r * 60) + ' min');
  const horizon = HORIZONS.find((h) => h.days === S.h)?.label ?? `${S.h} days`;
  return [
    ['Intake', `{${ch.join(', ') || 'no change'}, horizon: ${horizon}}`],
    ['Data agent', `${m.nights} nights · caffeine β̂ = ${fx(fits.fS.b[1], 2)} ± ${fx(fits.fS.se[1], 2)} h/h`],
    ['Evidence agent', `prior ${fx(PRIORS.c.mu, 2)} ± ${fx(PRIORS.c.s0, 2)} (demo) · a₀ = 0.3`],
    ['Simulation', `posterior β = ${fx(P.c.m, 2)} ± ${fx(P.c.s, 2)} · 400 draws, code`],
    ['Safety', 'no drugs/diagnosis ✓ · range language ✓'],
  ];
}
