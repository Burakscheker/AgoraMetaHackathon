"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { demoAnalysis, demoMessages, demoProfile } from "./demoData";
import { openingLine } from "./prompts";
import { overallLevel, type Analysis } from "./schema";
import type { ApiError, ChatMessage, ChildProfile, MoodHint, Role } from "./types";

export type View = "child" | "supervisor";
export type Status = "idle" | "loading" | "error";

interface AppState {
  view: View;
  profile: ChildProfile;
  messages: ChatMessage[];
  analysis: Analysis | null;
  /** Model id that produced the current analysis. */
  analysisModel: string | null;
  /** Number of child messages the current analysis covers. */
  analyzedCount: number;
  analysisStatus: Status;
  analysisError: string | null;
  bunnyStatus: Status;
  bunnyError: string | null;
  /** Whether the bunny reads her replies aloud. */
  voiceEnabled: boolean;

  toggleView: () => void;
  toggleVoice: () => void;
  setProfile: (p: ChildProfile) => void;
  sendChildMessage: (text: string) => Promise<void>;
  retryBunny: () => Promise<void>;
  runAnalysis: () => Promise<void>;
  loadDemo: () => void;
  resetSession: () => void;
}

const MAX_HISTORY = 40;

const newMessage = (role: Role, text: string): ChatMessage => ({
  id: crypto.randomUUID(),
  role,
  text,
  ts: Date.now(),
});

async function postJson<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Sunucuya ulaşılamadı. İnternet bağlantısını kontrol edin.");
  }
  const data = (await res.json().catch(() => null)) as (T & Partial<ApiError>) | null;
  if (!res.ok || !data) throw new Error(data?.error ?? `İstek başarısız (${res.status}).`);
  return data;
}

// Only the newest analysis request may write its result.
let analysisRequestId = 0;

const childCount = (messages: ChatMessage[]) => messages.filter((m) => m.role === "child").length;

export const useApp = create<AppState>()(
  persist(
    (set, get) => {
      function moodHint(): MoodHint | undefined {
        const a = get().analysis;
        if (!a) return undefined;
        const last = a.messages.at(-1);
        return { mood: last?.emotion ?? a.overallMood, level: overallLevel(a) };
      }

      async function requestBunnyReply() {
        set({ bunnyStatus: "loading", bunnyError: null });
        const { profile, messages } = get();
        try {
          const { reply } = await postJson<{ reply: string }>("/api/chat", {
            profile,
            messages: messages.slice(-MAX_HISTORY),
            hint: moodHint(),
          });
          set((s) => ({ messages: [...s.messages, newMessage("bunny", reply)], bunnyStatus: "idle" }));
        } catch (err) {
          set({ bunnyStatus: "error", bunnyError: (err as Error).message });
        }
      }

      return {
        view: "child",
        profile: { name: "", age: 7 },
        messages: [],
        analysis: null,
        analysisModel: null,
        analyzedCount: 0,
        analysisStatus: "idle",
        analysisError: null,
        bunnyStatus: "idle",
        bunnyError: null,
        voiceEnabled: true,

        toggleView: () => set((s) => ({ view: s.view === "child" ? "supervisor" : "child" })),

        toggleVoice: () => set((s) => ({ voiceEnabled: !s.voiceEnabled })),

        setProfile: (profile) => set({ profile }),

        sendChildMessage: async (raw) => {
          const text = raw.trim().slice(0, 1000);
          if (!text || get().bunnyStatus === "loading") return;
          set((s) => {
            const opening = s.messages.length === 0 ? [newMessage("bunny", openingLine(s.profile))] : [];
            return { messages: [...s.messages, ...opening, newMessage("child", text)] };
          });
          void get().runAnalysis();
          await requestBunnyReply();
        },

        retryBunny: async () => {
          if (get().messages.at(-1)?.role !== "child") return;
          await requestBunnyReply();
        },

        runAnalysis: async () => {
          const { profile, messages } = get();
          const count = childCount(messages);
          if (count === 0) return;
          const id = ++analysisRequestId;
          set({ analysisStatus: "loading", analysisError: null });
          try {
            const { analysis, model } = await postJson<{ analysis: Analysis; model: string }>("/api/analyze", {
              profile,
              messages: messages.slice(-MAX_HISTORY),
            });
            if (id !== analysisRequestId) return;
            set({ analysis, analysisModel: model, analyzedCount: count, analysisStatus: "idle" });
          } catch (err) {
            if (id !== analysisRequestId) return;
            set({ analysisStatus: "error", analysisError: (err as Error).message });
          }
        },

        loadDemo: () => {
          analysisRequestId++;
          const base = Date.now() - demoMessages.length * 45_000;
          set({
            profile: demoProfile,
            messages: demoMessages.map((m, i) => ({ ...m, id: crypto.randomUUID(), ts: base + i * 45_000 })),
            analysis: demoAnalysis,
            analysisModel: "demo",
            analyzedCount: demoMessages.filter((m) => m.role === "child").length,
            analysisStatus: "idle",
            analysisError: null,
            bunnyStatus: "idle",
            bunnyError: null,
          });
        },

        resetSession: () => {
          analysisRequestId++;
          set({
            messages: [],
            analysis: null,
            analysisModel: null,
            analyzedCount: 0,
            analysisStatus: "idle",
            analysisError: null,
            bunnyStatus: "idle",
            bunnyError: null,
          });
        },
      };
    },
    {
      name: "pamuk-session-v1",
      partialize: (s) => ({
        view: s.view,
        profile: s.profile,
        messages: s.messages,
        analysis: s.analysis,
        analysisModel: s.analysisModel,
        analyzedCount: s.analyzedCount,
        voiceEnabled: s.voiceEnabled,
      }),
    },
  ),
);

export { childCount };
