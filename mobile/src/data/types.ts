import type { DocumentSnapshot, Timestamp } from 'firebase/firestore';

import type { DayPlan } from '@/engine';

/**
 * Firestore data contract shared by the whole team. Paths:
 *
 *   users/{uid}                      UserProfile    public to signed-in users
 *   users/{uid}/settings/habits      HabitsDoc      private
 *   users/{uid}/nights/{yyyy-mm-dd}  NightDoc       private
 *   users/{uid}/meals/{auto}         MealDoc        private
 *   users/{uid}/events/{auto}        ActivityDoc    private, append-only (XP and badges)
 *   users/{uid}/settings/health      HealthSetupDoc private: the health-score survey and targets
 *   users/{uid}/days/{yyyy-mm-dd}    DayDoc         private: one closed day of the health score
 *   posts/{auto}                     PostDoc        public to signed-in users
 *   posts/{id}/likes/{uid}           LikeDoc
 *
 * Access rules live in /firestore.rules. Clock times are hours since the previous
 * midnight, so 24.5 means 00:30.
 */

export type WithId<T> = T & { id: string };

/** Reads a snapshot with pending server timestamps estimated instead of null. */
export const withId = <T>(s: DocumentSnapshot): WithId<T> => ({ id: s.id, ...(s.data({ serverTimestamps: 'estimate' }) as T) });

export interface UserProfile {
  displayName: string;
  /** One letter or emoji. */
  avatar: string;
  /** Engagement XP for badges (services/scoring.ts). */
  points: number;
  /** Health score, 0–1000, from the server's scoring engine; absent until the survey is done. */
  healthScore?: number;
  /** The last day closed into healthScore, yyyy-mm-dd. */
  scoreDate?: string;
  badges: string[];
  /** 'ece' when the account was filled with the demo persona. */
  persona: 'ece' | null;
  createdAt: Timestamp;
}

/** The lab's "current" arm: this person's usual day. */
export type HabitsDoc = DayPlan & { updatedAt: Timestamp };

export interface NightDoc {
  /** The evening's date, yyyy-mm-dd (also the document id). */
  date: string;
  lastCaffeine: number;
  screenOff: number;
  bedtime: number;
  sleepHours: number;
  focusHours: number;
  /** 0–100. */
  energy: number;
  source: 'log' | 'demo';
  createdAt: Timestamp;
}

export interface MealItem {
  name: string;
  kcal: number;
  /** Grams. */
  protein: number;
  carbs: number;
  fat: number;
}

/** Nutrition of a meal from the server's food table (grams, except kcal and portions). */
export interface NutritionTotals {
  kcal: number;
  protein: number;
  carbs: number;
  freeSugar: number;
  fat: number;
  satFat: number;
  fiber: number;
  salt: number;
  fruitVegPortions: number;
}

export interface MealDoc {
  /** Compressed JPEG as a data URI (no Cloud Storage on the free plan), or null. */
  photo: string | null;
  items: MealItem[];
  totalKcal: number;
  /** Who produced the estimate: the offline mock, the AI service, or the person. */
  source: 'mock' | 'ai' | 'manual';
  model: string | null;
  /** Present when the estimate came from the server; the day score counts it. */
  totals?: NutritionTotals | null;
  createdAt: Timestamp;
}

export type Sex = 'male' | 'female';
export interface BodyInput {
  heightCm: number;
  weightKg: number;
  age: number;
  sex: Sex;
}
export interface TobaccoInput {
  cigarettes: { kind: 'never' } | { kind: 'former'; yearsSinceQuit: number } | { kind: 'current'; perDay: number };
  hookahPerWeek: number;
  eCigarette: boolean;
  passive: boolean;
}
export const SURVEY_ITEMS = ['activity', 'sleep', 'diet', 'alcohol', 'stress', 'sugaryDrinks'] as const;
/** 0 (worst) to 4 (best) per item. */
export type SurveyAnswers = Record<(typeof SURVEY_ITEMS)[number], number>;

/** Daily targets the server derives from the body data. */
export interface Targets {
  kcal: number;
  proteinMinG: number;
  fiberG: number;
  saltMaxG: number;
  fruitVegPortions: number;
  steps: number;
  exerciseMinutes: number;
  waterMl: number;
  [key: string]: number | string;
}

export interface HealthSetupDoc {
  body: BodyInput;
  tobacco: TobaccoInput;
  survey: SurveyAnswers;
  targets: Targets;
  tobaccoBaselinePerDay: number;
  startScore: number;
  updatedAt: Timestamp;
}

/** What the day score is computed from; a missing part counts as neutral. */
export interface DayInput {
  nutrition?: { mealsLogged: number; kcal: number; protein: number; fiber: number; sugar: number; salt: number; satFat: number; fruitVegPortions: number };
  activity?: { steps?: number; exerciseMinutes?: number };
  tobacco?: { cigarettes: number; hookahSessions: number };
  sleep?: { hours: number; bedtimeDeviationH?: number };
  waterMl?: number;
  alcohol?: { drinksLast7Days: number };
}

export interface DayDoc {
  date: string;
  input: DayInput;
  /** Drinks on this day alone, for the next days' 7-day total. */
  alcoholDrinks: number;
  dayScore: number;
  items: Record<string, number | null>;
  scoreBefore: number;
  scoreAfter: number;
  createdAt: Timestamp;
}

/** Things worth points. Add new ones here and in POINTS (services/scoring.ts). */
export type ActivityType =
  | 'simulation_run'
  | 'night_logged'
  | 'meal_logged'
  | 'post_created'
  | 'post_liked'
  | 'card_shared'
  | 'experiment_run';

export interface ActivityDoc {
  type: ActivityType;
  meta: Record<string, string | number | boolean>;
  points: number;
  at: Timestamp;
}

/** A "Future me" card frozen into a post, so the post keeps its numbers. */
export interface FutureCard {
  /** "2036" or "+2 weeks". */
  year: string;
  level: string;
  levelScore: number;
  perNight: string;
  total: string;
  energy: string;
  change: string;
}

export interface PostDoc {
  authorId: string;
  authorName: string;
  authorAvatar: string;
  text: string;
  /** Compressed JPEG data URI, or null. */
  image: string | null;
  card: FutureCard | null;
  likeCount: number;
  createdAt: Timestamp;
}

export interface LikeDoc {
  at: Timestamp;
}
