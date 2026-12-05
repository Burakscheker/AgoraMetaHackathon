"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Per-device preferences. Shared data (answers, reviews) lives in the repo, not here. */
interface DeviceState {
  /** Whether Rabit reads her lines aloud. */
  voiceEnabled: boolean;
  /** The student using this device, picked on the student portal. */
  studentId: string | null;

  toggleVoice: () => void;
  setStudent: (id: string | null) => void;
}

export const useDevice = create<DeviceState>()(
  persist(
    (set) => ({
      voiceEnabled: true,
      studentId: null,
      toggleVoice: () => set((s) => ({ voiceEnabled: !s.voiceEnabled })),
      setStudent: (studentId) => set({ studentId }),
    }),
    { name: "rabit-device-v1" },
  ),
);
