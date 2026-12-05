"use client";

import type { VoiceInputState } from "@/lib/voice/useVoiceInput";

interface MicButtonProps {
  state: VoiceInputState;
  /** Microphone loudness from 0 to 1, drawn as a ring while recording. */
  level: number;
  disabled: boolean;
  onClick: () => void;
}

/** Tap-to-talk button for children who cannot type yet. */
export function MicButton({ state, level, disabled, onClick }: MicButtonProps) {
  const recording = state === "recording";
  const transcribing = state === "transcribing";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={transcribing || (disabled && !recording)}
      aria-pressed={recording}
      aria-label={recording ? "Dinlemeyi bitir" : "Pamuk'a sesle anlat"}
      className={`relative isolate grid h-12 w-12 shrink-0 place-items-center rounded-full text-white shadow-md transition disabled:scale-100 disabled:bg-sky-200 ${
        recording ? "bg-rose-500" : "bg-sky-400 hover:scale-105 hover:bg-sky-500"
      }`}
    >
      {recording && (
        <span
          aria-hidden
          className="absolute inset-0 -z-10 rounded-full bg-rose-300/70 transition-transform duration-100"
          style={{ transform: `scale(${1.15 + level * 0.6})` }}
        />
      )}
      {transcribing ? (
        <span aria-hidden className="h-5 w-5 animate-spin rounded-full border-[3px] border-white border-t-transparent" />
      ) : (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden>
          <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Z" />
          <path d="M18 11a1 1 0 1 0-2 0 4 4 0 0 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.91V19H9a1 1 0 1 0 0 2h6a1 1 0 1 0 0-2h-2v-2.09A6 6 0 0 0 18 11Z" />
        </svg>
      )}
    </button>
  );
}
