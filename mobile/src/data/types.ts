import type { DocumentSnapshot, Timestamp } from 'firebase/firestore';

import type { DayPlan } from '@/engine';

/**
 * Firestore data contract shared by the whole team. Paths:
 *
 *   users/{uid}                      UserProfile    public to signed-in users
 *   users/{uid}/settings/habits      HabitsDoc      private
 *   users/{uid}/nights/{yyyy-mm-dd}  NightDoc       private
 *   users/{uid}/meals/{auto}         MealDoc        private
 *   users/{uid}/events/{auto}        ActivityDoc    private, append-only (scoring reads it)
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
  /** Owned by the scoring system (services/scoring.ts). */
  points: number;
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

export interface MealDoc {
  /** Compressed JPEG as a data URI (no Cloud Storage on the free plan), or null. */
  photo: string | null;
  items: MealItem[];
  totalKcal: number;
  /** Who produced the estimate: the offline mock, the AI service, or the person. */
  source: 'mock' | 'ai' | 'manual';
  model: string | null;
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
