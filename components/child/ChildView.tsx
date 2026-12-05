"use client";

import { useEffect, useRef, useState } from "react";
import { faceForEmotion } from "@/lib/labels";
import { openingLine } from "@/lib/prompts";
import { useApp } from "@/lib/store";
import { useSpeaker } from "@/lib/voice/useSpeaker";
import { useVoiceCapabilities } from "@/lib/voice/useVoiceCapabilities";
import { useVoiceInput, type VoiceProblem } from "@/lib/voice/useVoiceInput";
import { Bunny } from "./Bunny";
import { MessageInput } from "./MessageInput";
import { MicButton } from "./MicButton";
import { SpeechBubble } from "./SpeechBubble";

const OOPS = "Ah, kulaklarım bir an karıştı 🙈 Bir daha dener misin?";
const VOICE_HINTS: Record<VoiceProblem, string> = {
  "not-heard": "Seni tam duyamadım 🐰 Biraz daha yüksek sesle söyler misin?",
  "no-mic": "Seni duyabilmem için bir büyüğünden mikrofon izni istemelisin 🐰",
  error: OOPS,
};
/** Quiet listening turns in a row before the conversation pauses (each waits about 7 seconds). */
const MAX_SILENT_TURNS = 2;

export function ChildView() {
  const profile = useApp((s) => s.profile);
  const messages = useApp((s) => s.messages);
  const analysis = useApp((s) => s.analysis);
  const bunnyStatus = useApp((s) => s.bunnyStatus);
  const sendChildMessage = useApp((s) => s.sendChildMessage);
  const retryBunny = useApp((s) => s.retryBunny);
  const voiceEnabled = useApp((s) => s.voiceEnabled);
  const toggleVoice = useApp((s) => s.toggleVoice);
  const [typing, setTyping] = useState(false);
  // A voice hint takes over the bubble until the child sends something.
  const [hint, setHint] = useState<{ id: number; text: string } | null>(null);
  const capabilities = useVoiceCapabilities();
  const { speaking, speak, stop: stopSpeaking } = useSpeaker();

  const send = (text: string) => {
    setHint(null);
    stopSpeaking();
    void sendChildMessage(text);
  };

  // Hands-free conversation: after each reply the bunny listens again until the mic button ends it.
  const [conversation, setConversation] = useState(false);
  const silentTurns = useRef(0);

  const endConversation = (problem?: VoiceProblem) => {
    setConversation(false);
    silentTurns.current = 0;
    if (!problem) return;
    const text = VOICE_HINTS[problem];
    setHint({ id: Date.now(), text });
    if (voiceEnabled) void speak(text);
  };

  const voiceInput = useVoiceInput({
    onText: (text) => {
      silentTurns.current = 0;
      send(text);
    },
    onProblem: (problem) => {
      // A child who is thinking stays quiet for a while; keep listening a few times before giving up.
      if (problem === "not-heard" && silentTurns.current < MAX_SILENT_TURNS) {
        silentTurns.current += 1;
        return;
      }
      endConversation(problem);
    },
  });

  // Read each new reply aloud once; a session restored from localStorage stays quiet.
  const lastMessage = messages.at(-1);
  const spokenId = useRef(lastMessage?.id);
  useEffect(() => {
    if (lastMessage?.role !== "bunny" || lastMessage.id === spokenId.current) return;
    spokenId.current = lastMessage.id;
    if (voiceEnabled) void speak(lastMessage.text);
  }, [lastMessage, voiceEnabled, speak]);

  const thinking = bunnyStatus === "loading";
  const listening = voiceInput.state === "recording";
  // An unanswered child message after a reload counts as failed too, so the retry button shows.
  const failed = bunnyStatus === "error" || (!thinking && messages.at(-1)?.role === "child");

  // Listen again once the bunny has finished. The short delay lets a reply that just arrived start
  // speaking first (that re-runs this effect and cancels the timer), so the mic never hears the bunny.
  const { start: startListening, cancel: cancelListening } = voiceInput;
  const idle = voiceInput.state === "idle";
  useEffect(() => {
    if (!conversation || !idle || thinking || speaking || typing || failed) return;
    const timer = setTimeout(() => void startListening(), 500);
    return () => clearTimeout(timer);
  }, [conversation, idle, thinking, speaking, typing, failed, startListening]);
  const lastBunny = messages.findLast((m) => m.role === "bunny");
  const lastChild = messages.findLast((m) => m.role === "child");
  const bubbleText = failed ? OOPS : (hint?.text ?? lastBunny?.text ?? openingLine(profile));
  const bubbleKey = failed ? "oops" : hint ? `hint-${hint.id}` : (lastBunny?.id ?? "opening");
  const face = failed ? "caring" : listening ? "curious" : faceForEmotion(analysis?.messages.at(-1)?.emotion);

  return (
    <div className="font-rounded relative min-h-dvh overflow-hidden bg-gradient-to-b from-sky-100 via-rose-50 to-amber-50">
      <Decor />

      <button
        type="button"
        onClick={() => {
          if (voiceEnabled) stopSpeaking();
          toggleVoice();
        }}
        aria-pressed={voiceEnabled}
        aria-label={voiceEnabled ? "Pamuk'un sesini kapat" : "Pamuk'un sesini aç"}
        title={capabilities?.tts ? `Ses: ${capabilities.tts}` : undefined}
        className="fixed top-4 left-4 z-20 grid h-10 w-10 place-items-center rounded-full bg-white/70 text-lg shadow-sm ring-1 ring-black/5 backdrop-blur transition hover:bg-white"
      >
        <span aria-hidden>{voiceEnabled ? "🔊" : "🔇"}</span>
      </button>

      <main className="relative mx-auto flex h-dvh min-h-[34rem] max-w-3xl flex-col items-center gap-3 px-4 pt-16 pb-5">
        <SpeechBubble key={bubbleKey} text={bubbleText} thinking={thinking} onTypingChange={setTyping}>
          {failed && (
            <button
              type="button"
              onClick={() => void retryBunny()}
              className="mt-3 rounded-full bg-rose-100 px-4 py-1.5 text-sm font-bold text-rose-700 transition hover:bg-rose-200"
            >
              Tekrar dene
            </button>
          )}
          {voiceEnabled && !thinking && (
            <button
              type="button"
              onClick={() => void speak(bubbleText)}
              aria-label="Tekrar dinle"
              className="absolute -top-3 -right-3 grid h-10 w-10 place-items-center rounded-full bg-rose-100 text-lg shadow-sm ring-1 ring-rose-200 transition hover:scale-105 hover:bg-rose-200"
            >
              <span aria-hidden>{speaking ? "🔉" : "🔈"}</span>
            </button>
          )}
        </SpeechBubble>

        <div className="flex min-h-0 w-full flex-1 items-center justify-center">
          <Bunny
            face={face}
            thinking={thinking}
            talking={(typing || speaking) && !thinking}
            className="h-full max-h-96 min-h-36 w-auto drop-shadow-[0_12px_18px_rgba(160,110,120,0.18)]"
          />
        </div>

        <div className="flex w-full flex-col items-center gap-3">
          {lastChild && (
            <p
              key={lastChild.id}
              className="pop-in max-w-md self-center rounded-3xl rounded-br-md bg-sky-200/70 px-4 py-2 text-base font-semibold text-sky-900 sm:self-end sm:mr-[12%]"
            >
              {lastChild.text}
            </p>
          )}
          <MessageInput
            disabled={thinking || voiceInput.state !== "idle"}
            onSend={send}
            mic={
              capabilities?.stt ? (
                <MicButton
                  active={conversation}
                  state={voiceInput.state}
                  level={voiceInput.level}
                  disabled={thinking}
                  onClick={() => {
                    if (conversation) {
                      cancelListening();
                      endConversation();
                      return;
                    }
                    // The bunny must be quiet, or the microphone hears her instead of the child.
                    stopSpeaking();
                    setHint(null);
                    silentTurns.current = 0;
                    setConversation(true);
                    void startListening();
                  }}
                />
              ) : null
            }
          />
        </div>
      </main>
    </div>
  );
}

function Decor() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="cloud absolute top-[8%] left-[6%] h-16 w-40 rounded-full bg-white/70 blur-[2px]" />
      <div className="cloud absolute top-[18%] right-[8%] h-12 w-32 rounded-full bg-white/60 blur-[2px] [animation-delay:-6s]" />
      <div className="cloud absolute top-[38%] left-[-2%] h-10 w-28 rounded-full bg-white/50 blur-[2px] [animation-delay:-11s]" />
      <div className="absolute -bottom-[30vh] left-1/2 h-[55vh] w-[160vw] -translate-x-1/2 rounded-[50%] bg-emerald-100/80" />
      <div className="absolute top-[30%] right-[14%] text-2xl text-amber-300">✦</div>
      <div className="absolute top-[52%] left-[12%] text-xl text-rose-300">♥</div>
      <div className="absolute top-[12%] left-[45%] text-lg text-sky-300">✦</div>
    </div>
  );
}
