import type { BodyInput, DayInput } from '@/data/types';

import { n1 } from '@/lib/format';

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
