import type { BodyInput, DayInput } from '@/data/types';

import { n0, n1, signed, water } from '@/lib/format';

import { apiPost } from './api';

/**
 * "If you keep this up": where the health score goes if the recent closed days repeat, and where with
 * one change. The server runs the scoring engine forward (server/lib/scoring/project.ts); the weights
 * stay there, only score ranges come back.
 */

export type Lever = 'sleep' | 'steps' | 'water' | 'smoke_less' | 'no_alcohol';
export type Horizon = 30 | 90 | 365;
/** 10th, 25th, 50th, 75th and 90th percentile. */
export type Quantiles = [number, number, number, number, number];

export interface Projection {
  days: number[];
  now: Quantiles[];
  changed: Quantiles[];
  dayMean: { now: number; changed: number };
  /** Changed minus current score at the horizon, path by path. */
  gain: Quantiles;
  /** The change per day in the person's units (hours, steps, ml, cigarettes, drinks); null if never logged. */
  effect: { perDay: number; loggedDays: number } | null;
  max: number;
  basedOnDays: number;
}

/** The fewest closed days the server projects from. */
export const MIN_DAYS = 3;

export const LEVERS: { id: Lever; chip: string; change: string; share: string }[] = [
  { id: 'sleep', chip: `Sleep ${n1(7.5)} h`, change: `If you sleep at least ${n1(7.5)} hours every night`, share: `${n1(7.5)} hours of sleep every night` },
  { id: 'steps', chip: 'Step target', change: 'If you hit your step target every day', share: 'my daily step target' },
  { id: 'water', chip: 'Water target', change: 'If you drink your water target every day', share: 'my daily water target' },
  { id: 'smoke_less', chip: 'Half the cigarettes', change: 'If you cut cigarettes in half', share: 'half the cigarettes' },
  { id: 'no_alcohol', chip: 'No alcohol', change: 'If you quit alcohol', share: 'alcohol-free weeks' },
];

export const HORIZONS: { value: Horizon; label: string; span: string }[] = [
  { value: 30, label: '1 month', span: 'in 1 month' },
  { value: 90, label: '3 months', span: 'in 3 months' },
  { value: 365, label: '1 year', span: 'in 1 year' },
];

export const projectScore = (args: {
  currentScore: number;
  body: BodyInput;
  tobaccoBaselinePerDay: number;
  days: DayInput[];
  lever: Lever;
  horizon: Horizon;
}) => apiPost<Projection>('/score/project', args);

export interface ResultTile {
  value: string;
  label: string;
}

const big = (n: number) => (n >= 1_000_000 ? `${n1(n / 1_000_000, 1, true)} M` : n0(n));

/**
 * The cards under the two charts: what the change asks for a day, what it adds up to over the horizon,
 * the points it gains and the score it leads to. The first two come from the person's own logged days.
 */
export function resultTiles(p: Projection, lever: Lever, horizon: Horizon): ResultTile[] {
  const over = `over ${HORIZONS.find((h) => h.value === horizon)?.label ?? ''}`;
  const span = HORIZONS.find((h) => h.value === horizon)?.span ?? '';
  const end = { now: p.now[p.now.length - 1], changed: p.changed[p.changed.length - 1] };
  const tiles: ResultTile[] = [];
  const per = p.effect?.perDay ?? 0;
  if (per > 0) {
    const total = per * horizon;
    switch (lever) {
      case 'sleep':
        tiles.push({ value: `+${n0(per * 60)} min`, label: 'more sleep a night' }, { value: `+${n0(total)} h`, label: `more sleep ${over}` });
        break;
      case 'steps':
        tiles.push({ value: `+${n0(per)}`, label: 'more steps a day' }, { value: `+${big(total)}`, label: `more steps ${over}` });
        break;
      case 'water':
        tiles.push({ value: `+${water(per)}`, label: 'more water a day' }, { value: `+${water(total)}`, label: `more water ${over}` });
        break;
      case 'smoke_less':
        tiles.push({ value: `−${n1(per, 1, true)}`, label: 'fewer cigarettes a day' }, { value: big(total), label: `fewer cigarettes ${over}` });
        break;
      case 'no_alcohol':
        tiles.push({ value: `−${n1(per * 7, 1, true)}`, label: 'fewer drinks a week' }, { value: big(total), label: `fewer drinks ${over}` });
        break;
    }
  }
  tiles.push(
    { value: `${signed(p.gain[0])} to ${signed(p.gain[4])}`, label: `points ${span}, from this change alone` },
    { value: `${n0(end.changed[0])}–${n0(end.changed[4])}`, label: `your score ${span} with it (now ${n0(end.now[0])}–${n0(end.now[4])})` },
  );
  return tiles;
}
