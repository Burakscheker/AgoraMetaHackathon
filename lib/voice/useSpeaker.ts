"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { speakable } from "./text";

/** Plays the bunny's lines through /api/speak, falling back to the browser's own Turkish voice. */
export function useSpeaker() {
  const [speaking, setSpeaking] = useState(false);
  // The id makes a late response from an older line drop itself instead of talking over the new one.
  const current = useRef<{ id: number; audio?: HTMLAudioElement; url?: string }>({ id: 0 });

  const stop = useCallback(() => {
    const c = current.current;
    c.id += 1;
    c.audio?.pause();
    if (c.url) URL.revokeObjectURL(c.url);
    c.audio = undefined;
    c.url = undefined;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    async (raw: string) => {
      stop();
      const text = speakable(raw);
      if (!text) return;
      const c = current.current;
      const id = c.id;
      const done = () => {
        if (c.id === id) stop();
      };
      setSpeaking(true);

      try {
        const res = await fetch("/api/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });
        if (!res.ok) throw new Error(`speak failed (${res.status})`);
        const blob = await res.blob();
        if (c.id !== id) return;
        c.url = URL.createObjectURL(blob);
        c.audio = new Audio(c.url);
        c.audio.onended = done;
        c.audio.onerror = done;
        await c.audio.play();
      } catch {
        if (c.id !== id) return;
        if (!speakInBrowser(text, done)) setSpeaking(false);
      }
    },
    [stop],
  );

  useEffect(() => stop, [stop]);

  return { speaking, speak, stop };
}

/** The browser's built-in voice. Needs a Turkish one: an English voice reading Turkish is worse than silence. */
function speakInBrowser(text: string, onEnd: () => void): boolean {
  if (!("speechSynthesis" in window)) return false;
  const voice = window.speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith("tr"));
  if (!voice) return false;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.pitch = 1.5;
  utterance.onend = onEnd;
  utterance.onerror = onEnd;
  window.speechSynthesis.speak(utterance);
  return true;
}
