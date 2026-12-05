"use client";

import type { VoiceInputState } from "@/lib/voice/useVoiceInput";

interface MicButtonProps {
  /** A hands-free conversation is running: the button ends it. */
  active: boolean;
  state: VoiceInputState;
  /** Microphone loudness from 0 to 1, drawn as a ring while recording. */
  level: number;
  disabled: boolean;
  onClick: () => void;
}

/** Starts and ends the hands-free voice conversation with the bunny. */
export function MicButton({ active, state, level, disabled, onClick }: MicButtonProps) {
  const recording = state === "recording";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled && !active}
      aria-pressed={active}
      aria-label={active ? "Sesli sohbeti bitir" : "Pamuk'la sesli konuş"}
      className={`relative isolate grid h-12 w-12 shrink-0 place-items-center rounded-full text-white shadow-md transition disabled:scale-100 disabled:bg-sky-200 ${
        active ? "bg-rose-500 hover:bg-rose-600" : "bg-sky-400 hover:scale-105 hover:bg-sky-500"
      }`}
    >
      {recording && (
        <span
          aria-hidden
          className="absolute inset-0 -z-10 rounded-full bg-rose-300/70 transition-transform duration-100"
          style={{ transform: `scale(${1.15 + level * 0.6})` }}
        />
      )}
      {state === "transcribing" ? (
        <span aria-hidden className="h-5 w-5 animate-spin rounded-full border-[3px] border-white border-t-transparent" />
      ) : active && !recording ? (
        // Conversation is on but the bunny is talking or thinking: show how to end it.
        <span aria-hidden className="h-4 w-4 rounded-[3px] bg-white" />
      ) : (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden>
          <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Z" />
          <path d="M18 11a1 1 0 1 0-2 0 4 4 0 0 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.91V19H9a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2h-2v-2.09A6 6 0 0 0 18 11Z" />
        </svg>
      )}
    </button>
  );
}
