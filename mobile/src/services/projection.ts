import type { BodyInput, DayInput } from '@/data/types';

import { apiPost } from './api';

/**
 * "Böyle devam edersen": where the health score goes if the recent closed days repeat, and where with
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
  { id: 'sleep', chip: 'Uyku 7,5 sa', change: 'Her gece en az 7,5 saat uyursan', share: 'her gece 7,5 saat uyku' },
  { id: 'steps', chip: 'Adım hedefi', change: 'Her gün adım hedefini tutturursan', share: 'her gün adım hedefi' },
  { id: 'water', chip: 'Su hedefi', change: 'Her gün su hedefini içersen', share: 'her gün su hedefi' },
  { id: 'smoke_less', chip: 'Sigara yarıya', change: 'Sigarayı yarıya indirirsen', share: 'sigarayı yarıya indirmek' },
  { id: 'no_alcohol', chip: 'Alkolsüz', change: 'Alkolü bırakırsan', share: 'alkolsüz haftalar' },
];

export const HORIZONS: { value: Horizon; label: string; span: string }[] = [
  { value: 30, label: '1 ay', span: '1 ay sonra' },
  { value: 90, label: '3 ay', span: '3 ay sonra' },
  { value: 365, label: '1 yıl', span: '1 yıl sonra' },
];

export const projectScore = (args: {
  currentScore: number;
  body: BodyInput;
  tobaccoBaselinePerDay: number;
  days: DayInput[];
  lever: Lever;
  horizon: Horizon;
}) => apiPost<Projection>('/score/project', args);
