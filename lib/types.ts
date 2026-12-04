export type Role = "child" | "bunny";

export interface ChatMessage {
  id: string;
  role: Role;
  text: string;
  ts: number;
}

export interface ChildProfile {
  name: string;
  age: number;
}

/** Hint the latest analysis gives the bunny so it can adjust its tone. */
export interface MoodHint {
  mood: string;
  level: string;
}

export interface ApiError {
  error: string;
  code: "NO_API_KEY" | "BAD_REQUEST" | "UPSTREAM" | "TIMEOUT" | "BAD_OUTPUT";
}

export const BUNNY_NAME = "Pamuk";
export const MIN_AGE = 4;
export const MAX_AGE = 12;
