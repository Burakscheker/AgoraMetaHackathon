import type {
  Answer,
  AnswerFilter,
  Assessment,
  Observation,
  Question,
  ReviewDecision,
  Student,
} from "./types";

/**
 * Everything the two portals read and write. The UI only talks to this interface:
 * the mock below runs in the browser today, a Supabase implementation replaces it later.
 */
export interface RabitRepo {
  listStudents(): Promise<Student[]>;

  /** The question the child should hear next, or null when the session is over. */
  nextQuestion(studentId: string): Promise<Question | null>;
  listQuestions(studentId: string): Promise<Question[]>;

  /** Stores the child's answer as "pending" until a teacher reviews it. */
  submitAnswer(input: { questionId: string; studentId: string; transcript: string; needsAdult?: boolean }): Promise<Answer>;
  /** Newest first. */
  listAnswers(filter?: AnswerFilter): Promise<Answer[]>;
  reviewAnswer(answerId: string, decision: ReviewDecision): Promise<void>;

  /** Newest first. */
  listObservations(studentId: string): Promise<Observation[]>;
  addObservation(studentId: string, text: string): Promise<Observation>;

  getAssessment(studentId: string): Promise<Assessment | null>;

  /** Calls `onChange` whenever data changes, from this tab or another device. Returns an unsubscribe. */
  subscribe(onChange: () => void): () => void;

  /** Demo only: put the sample class back. */
  resetDemo?(): Promise<void>;
}

export { mockRepo as repo } from "./mockRepo";
