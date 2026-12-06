import { useSyncExternalStore } from 'react';

import type { HealthSetupDoc, LogEntry } from '@/data/types';
import { isoDay } from '@/lib/dates';
import type { MealEstimate } from '@/services/ai';
import type { LogCheck } from '@/services/review';
import type { ChatWorkout } from '@/services/workouts';
import type { FollowUpKey } from '@/services/survey';

/**
 * Today's conversation, kept in memory for the app session: leaving the chat and coming back
 * keeps it, a new day or another account starts fresh. Nothing here is saved anywhere.
 */

/** One tool the assistant used for a reply, shown above it ("Used 2 tools"). */
export interface ToolStep {
  /** The tool's name, e.g. parse_daily_log. */
  name: string;
  /** What it found or did, in a few words. */
  detail: string;
}

/** "Add these to today?" with the rows a note would add. */
export interface ConfirmMessage {
  id: string;
  kind: 'confirm';
  /** The note as typed, put back in the input by Edit. */
  note: string;
  entry: LogEntry;
  /** The meal read from the note, or null when it named no food. */
  meal: MealEstimate | null;
  /** A workout read from the note (with its minutes), saved to the Workout tab on Add. */
  workout?: ChatWorkout | null;
  workoutSaved?: boolean;
  /** What the server still wants to know about today (sleep, steps…); asked after Add so they don't crowd the card. */
  questions?: string[];
  /** The server's review of each field of the note; marked fields are pointed out on the card. */
  checks?: LogCheck[];
  state: 'open' | 'adding' | 'added' | 'dismissed';
  /** Today's log after this entry was added; set once, so a retry never adds it twice. */
  total?: LogEntry;
  mealSaved?: boolean;
  /** The quiet line that replaces the buttons. */
  outcome?: string;
}

/** One survey question the start screens skipped, with its options. */
export interface FollowUpMessage {
  id: string;
  kind: 'followup';
  key: FollowUpKey;
  question: string;
  options: string[];
  state: 'open' | 'busy' | 'answered';
  chosen?: number;
}

export type Message = (
  | { id: string; kind: 'user'; text: string }
  | { id: string; kind: 'text'; text: string }
  /** The start questions come first: text and a button to the start screens. */
  | { id: string; kind: 'setup'; text: string }
  /** A closed day: text and the day's items. */
  | { id: string; kind: 'closed'; text: string; items: Record<string, number | null> }
  /** Sleep, water and the like are entered by hand: text and a button to the daily log (or, for exercise, to Workout). */
  | { id: string; kind: 'manual'; text: string; target: 'log' | 'workout' }
  | ConfirmMessage
  | FollowUpMessage
) & {
  /** The tools behind an assistant message, in the order they ran. */
  tools?: ToolStep[];
};

type Draft<M> = M extends unknown ? Omit<M, 'id'> : never;
export type NewMessage = Draft<Message>;

export interface ChatState {
  uid: string;
  date: string;
  messages: Message[];
  /** Replies being prepared; the typing bubble shows while above zero. */
  pending: number;
  /** undefined while loading, null when the start questions are not answered yet. */
  setup: HealthSetupDoc | null | undefined;
  setupError: string | null;
  closedToday: boolean;
  /** Whether today's follow-up question has been considered (at most one a day). */
  followUp: 'unchecked' | 'checking' | 'done';
}

const blank = (uid: string, keep?: ChatState): ChatState => ({
  uid,
  date: isoDay(),
  messages: [],
  pending: 0,
  setup: keep?.setup,
  setupError: keep?.setupError ?? null,
  closedToday: false,
  followUp: 'unchecked',
});

const EMPTY = blank('');
let state = EMPTY;
let seq = 0;
const listeners = new Set<() => void>();

function set(next: ChatState) {
  state = next;
  for (const listener of listeners) listener();
}

/** Starts a fresh conversation on a new day (the setup is kept) or for another account. */
export function ensure(uid: string): void {
  if (state.uid !== uid) set(blank(uid));
  else if (state.date !== isoDay()) set(blank(uid, state));
}

export const current = () => state;

export function update(uid: string, change: (s: ChatState) => Partial<ChatState>): void {
  ensure(uid);
  set({ ...state, ...change(state) });
}

export function post(uid: string, message: NewMessage): string {
  const id = String(++seq);
  update(uid, (s) => ({ messages: [...s.messages, { ...message, id }] }));
  return id;
}

export const say = (uid: string, text: string, tools?: ToolStep[]) => post(uid, { kind: 'text', text, tools });

export function busy(uid: string, delta: 1 | -1): void {
  update(uid, (s) => ({ pending: Math.max(0, s.pending + delta) }));
}

export function patchConfirm(uid: string, id: string, change: Partial<Omit<ConfirmMessage, 'id' | 'kind'>>): void {
  update(uid, (s) => ({ messages: s.messages.map((m) => (m.id === id && m.kind === 'confirm' ? { ...m, ...change } : m)) }));
}

export function patchFollowUp(uid: string, id: string, change: Partial<Omit<FollowUpMessage, 'id' | 'kind'>>): void {
  update(uid, (s) => ({ messages: s.messages.map((m) => (m.id === id && m.kind === 'followup' ? { ...m, ...change } : m)) }));
}

export const findMessage = (id: string) => state.messages.find((m) => m.id === id);

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// Yesterday's conversation is never shown, even before the next action starts today's.
const snapshot = () => (state.date === isoDay() ? state : EMPTY);

/** The conversation for `uid`, re-rendering on every change. */
export function useChat(uid: string): ChatState {
  const s = useSyncExternalStore(subscribe, snapshot);
  return s.uid === uid ? s : EMPTY;
}
