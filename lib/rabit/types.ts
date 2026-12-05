import type { ConcernLevel, Emotion } from "../schema";

/**
 * Data contract shared by the two portals and the backend.
 * Timestamps are ISO strings so Supabase `timestamptz` columns map one to one.
 */

export interface Student {
  id: string;
  name: string;
  age: number;
  classId: string;
  /** Emoji shown on the student picker and in the teacher's list. */
  avatar: string;
}

/** "explore" opens a new topic; "followup" checks an earlier finding again. */
export type QuestionKind = "explore" | "followup";

export interface Question {
  id: string;
  studentId: string;
  text: string;
  kind: QuestionKind;
  /** Teacher-facing note on why Glimmer asked this. Never shown to the child. */
  reason?: string;
  createdAt: string;
}

/**
 * pending: waiting for the teacher. approved: goes into history and the next assessment.
 * rejected: the transcript is wrong; never stored in history or used in analysis.
 * suspicious: the teacher will look again later.
 */
export type AnswerStatus = "pending" | "approved" | "rejected" | "suspicious";
export type ReviewDecision = Exclude<AnswerStatus, "pending">;

export interface Answer {
  id: string;
  questionId: string;
  studentId: string;
  /** Speech-to-text output, or what the child typed. */
  transcript: string;
  status: AnswerStatus;
  createdAt: string;
  reviewedAt?: string;
  /**
   * Set by Rabit's live reply when the answer may describe harm, abuse or danger.
   * The teacher sees it at once, before any review.
   */
  needsAdult?: boolean;
  /** Filled by the analysis pipeline after approval. */
  signal?: { emotion: Emotion; valence: number };
}

export interface Observation {
  id: string;
  studentId: string;
  text: string;
  createdAt: string;
}

export interface Pattern {
  /** Tentative wording: "… olabilir", never a verdict. */
  text: string;
  level: ConcernLevel;
  /** Ids of the approved answers this pattern rests on. */
  evidence: string[];
}

/** Glimmer's running assessment of one student, rebuilt from approved answers and observations. */
export interface Assessment {
  studentId: string;
  summary: string;
  patterns: Pattern[];
  themes: { name: string; count: number }[];
  nextStep: string;
  openQuestions: string[];
  model: string;
  updatedAt: string;
}

export interface AnswerFilter {
  studentId?: string;
  status?: AnswerStatus[];
}
