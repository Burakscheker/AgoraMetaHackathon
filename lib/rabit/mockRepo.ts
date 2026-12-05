import type { RabitRepo } from "./repo";
import { EXPLORE_BANK, seedDb, type RabitDb } from "./seed";
import type { Answer, Observation, Question } from "./types";

/**
 * Browser-only stand-in for the backend: the whole database lives in localStorage,
 * so the student tab and the teacher tab on the same machine see each other's changes
 * (the `storage` event fires in the other tab). Swap for the Supabase repo in `repo.ts`.
 */

const KEY = "rabit-db-v1";
const listeners = new Set<() => void>();

function load(): RabitDb {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    try {
      return JSON.parse(raw) as RabitDb;
    } catch {
      // A broken value falls through to a fresh seed.
    }
  }
  const db = seedDb();
  localStorage.setItem(KEY, JSON.stringify(db));
  return db;
}

function save(db: RabitDb) {
  localStorage.setItem(KEY, JSON.stringify(db));
  for (const fn of listeners) fn();
}

const now = () => new Date().toISOString();
const newest = <T extends { createdAt: string }>(a: T, b: T) => b.createdAt.localeCompare(a.createdAt);

export const mockRepo: RabitRepo = {
  async listStudents() {
    return load().students;
  },

  async nextQuestion(studentId) {
    const db = load();
    const answered = new Set(db.answers.filter((a) => a.studentId === studentId).map((a) => a.questionId));
    const planned = db.questions
      .filter((q) => q.studentId === studentId && !answered.has(q.id))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    if (planned) return planned;

    // The real pipeline lets Glimmer write the next question; the mock walks a fixed bank.
    const asked = new Set(db.questions.filter((q) => q.studentId === studentId).map((q) => q.text));
    const text = EXPLORE_BANK.find((t) => !asked.has(t));
    if (!text) return null;
    const question: Question = { id: crypto.randomUUID(), studentId, text, kind: "explore", createdAt: now() };
    db.questions.push(question);
    save(db);
    return question;
  },

  async listQuestions(studentId) {
    return load().questions.filter((q) => q.studentId === studentId);
  },

  async submitAnswer({ questionId, studentId, transcript, needsAdult }) {
    const db = load();
    const answer: Answer = {
      id: crypto.randomUUID(),
      questionId,
      studentId,
      transcript: transcript.trim().slice(0, 1000),
      status: "pending",
      createdAt: now(),
      ...(needsAdult ? { needsAdult: true } : {}),
    };
    db.answers.push(answer);
    save(db);
    return answer;
  },

  async listAnswers(filter = {}) {
    return load()
      .answers.filter(
        (a) =>
          (!filter.studentId || a.studentId === filter.studentId) && (!filter.status || filter.status.includes(a.status)),
      )
      .sort(newest);
  },

  async reviewAnswer(answerId, decision) {
    const db = load();
    const answer = db.answers.find((a) => a.id === answerId);
    if (!answer) return;
    answer.status = decision;
    answer.reviewedAt = now();
    save(db);
  },

  async listObservations(studentId) {
    return load()
      .observations.filter((o) => o.studentId === studentId)
      .sort(newest);
  },

  async addObservation(studentId, text) {
    const db = load();
    const observation: Observation = { id: crypto.randomUUID(), studentId, text: text.trim(), createdAt: now() };
    db.observations.push(observation);
    save(db);
    return observation;
  },

  async getAssessment(studentId) {
    return load().assessments.find((a) => a.studentId === studentId) ?? null;
  },

  subscribe(onChange) {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY || e.key === null) onChange();
    };
    listeners.add(onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(onChange);
      window.removeEventListener("storage", onStorage);
    };
  },

  async resetDemo() {
    save(seedDb());
  },
};
