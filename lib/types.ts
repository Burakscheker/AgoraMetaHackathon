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

/** Voice features the server has configured (`GET /api/voice`). */
export interface VoiceCapabilities {
  /** Speech-to-text engine, or null when speech input is off. */
  stt: string | null;
  /** Text-to-speech engine, or null when the server cannot speak. */
  tts: string | null;
}

export const BUNNY_NAME = "Rabit";
export const MIN_AGE = 4;
export const MAX_AGE = 12;
