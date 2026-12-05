"use client";

import { useEffect, useRef, useState } from "react";
import { repo } from "@/lib/rabit/repo";
import type { Question, Student } from "@/lib/rabit/types";
import { useDevice } from "@/lib/store";
import { useSpeaker } from "@/lib/voice/useSpeaker";
import { useVoiceCapabilities } from "@/lib/voice/useVoiceCapabilities";
import { useVoiceInput, type VoiceProblem } from "@/lib/voice/useVoiceInput";
import { Bunny } from "../child/Bunny";
import { MessageInput } from "../child/MessageInput";
import { MicButton } from "../child/MicButton";
import { SpeechBubble } from "../child/SpeechBubble";
import { ActivitySlot, Decor } from "./Decor";

/** Questions in one round; then Rabit says goodbye and the round ends ("oyun biter"). */
const ROUND_LENGTH = 3;
/** Quiet listening turns in a row before the mic pauses (each waits about 7 seconds). */
const MAX_SILENT_TURNS = 2;

const OOPS = "Ah, kulaklarım bir an karıştı 🙈 Bir daha deneyelim mi?";
const VOICE_HINTS: Record<VoiceProblem, string> = {
  "not-heard": "Seni duyamadım 🐰 Hazır olunca mikrofona dokun, seni dinlerim.",
  "no-mic": "Seni duyabilmem için bir büyüğünden mikrofon izni istemelisin 🐰 İstersen yazarak da anlatabilirsin.",
  error: OOPS,
};
// Rabit thanks the child without judging the answer; the teacher sees the content, the child never sees a review.
const ACKS = [
  "Anlattığın için teşekkürler, seni dinlemek çok güzel! 🐰",
  "Vay, bunu öğrendiğime sevindim!",
  "Harika, kulaklarım hep seni dinliyor 💕",
];

type Phase = "start" | "loading" | "question" | "ack" | "done" | "error";

interface Line {
  id: string;
  text: string;
}

export function StudentGame({ student, onSwitch }: { student: Student; onSwitch: () => void }) {
  const voiceEnabled = useDevice((s) => s.voiceEnabled);
  const toggleVoice = useDevice((s) => s.toggleVoice);
  const capabilities = useVoiceCapabilities();
  const { speaking, speak, stop: stopSpeaking } = useSpeaker();

  const [phase, setPhase] = useState<Phase>("start");
  const [question, setQuestion] = useState<Question | null>(null);
  const [answered, setAnswered] = useState(0);
  const [line, setLine] = useState<Line>({
    id: "hello",
    text: `Merhaba ${student.name}! Ben Rabit 🐰 Sana birkaç soru soracağım, sen de bana anlatacaksın. Hazır mısın?`,
  });
  const [lastAnswer, setLastAnswer] = useState<Line | null>(null);
  const [typing, setTyping] = useState(false);
  // The mic opens by itself after each question while this is on; the mic button turns it off and on.
  const [micOn, setMicOn] = useState(false);
  const silentTurns = useRef(0);
  // A mic problem shows as a note under Rabit, so the question stays on screen.
  const [notice, setNotice] = useState<string | null>(null);

  const say = (next: Line) => {
    setLine(next);
    if (voiceEnabled) void speak(next.text);
  };

  async function askNext(count: number) {
    setNotice(null);
    if (count >= ROUND_LENGTH) {
      setPhase("done");
      setMicOn(false);
      say({ id: "bye", text: `Bugünlük bu kadar ${student.name}! Benimle konuştuğun için çok mutluyum 🎉 Yine görüşelim!` });
      return;
    }
    setPhase("loading");
    try {
      const q = await repo.nextQuestion(student.id);
      if (!q) {
        setPhase("done");
        setMicOn(false);
        say({ id: "empty", text: "Bugün sana soracak sorum kalmadı 🐰 Yarın yine gel, olur mu?" });
        return;
      }
      setQuestion(q);
      setPhase("question");
      say({ id: q.id, text: q.text });
    } catch {
      setPhase("error");
      setLine({ id: `oops-${Date.now()}`, text: OOPS });
    }
  }

  async function submit(text: string) {
    if (!question || phase !== "question") return;
    stopSpeaking();
    silentTurns.current = 0;
    setNotice(null);
    setLastAnswer({ id: crypto.randomUUID(), text });
    setPhase("loading");
    try {
      await repo.submitAnswer({ questionId: question.id, studentId: student.id, transcript: text });
      setAnswered(answered + 1);
      setPhase("ack");
      say({ id: `ack-${question.id}`, text: ACKS[answered % ACKS.length] });
    } catch {
      setPhase("error");
      setLine({ id: `oops-${Date.now()}`, text: OOPS });
    }
  }

  const pauseMic = (problem?: VoiceProblem) => {
    setMicOn(false);
    silentTurns.current = 0;
    if (!problem) return;
    setNotice(VOICE_HINTS[problem]);
    if (voiceEnabled) void speak(VOICE_HINTS[problem]);
  };

  const voiceInput = useVoiceInput({
    onText: (text) => void submit(text),
    onProblem: (problem) => {
      // A child who is thinking stays quiet for a while; keep listening a few times before pausing.
      if (problem === "not-heard" && silentTurns.current < MAX_SILENT_TURNS) {
        silentTurns.current += 1;
        return;
      }
      pauseMic(problem);
    },
  });

  // Open the mic once Rabit has finished asking. The short delay lets a line that just arrived
  // start speaking first (that re-runs this effect and cancels the timer), so the mic never hears Rabit.
  const { start: startListening, cancel: cancelListening } = voiceInput;
  const idle = voiceInput.state === "idle";
  const canListen = Boolean(capabilities?.stt);
  useEffect(() => {
    if (!canListen || !micOn || phase !== "question" || !idle || speaking || typing) return;
    const timer = setTimeout(() => void startListening(), 500);
    return () => clearTimeout(timer);
  }, [canListen, micOn, phase, idle, speaking, typing, startListening]);

  // After the thank-you, move on to the next question.
  const advance = useRef(askNext);
  useEffect(() => {
    advance.current = askNext;
  });
  useEffect(() => {
    if (phase !== "ack" || speaking || typing) return;
    const timer = setTimeout(() => void advance.current(answered), 700);
    return () => clearTimeout(timer);
  }, [phase, speaking, typing, answered]);

  const begin = (count: number) => {
    // This tap is the user gesture the browser needs before it plays audio or opens the mic.
    silentTurns.current = 0;
    setMicOn(canListen);
    setAnswered(count);
    setLastAnswer(null);
    void askNext(count);
  };

  const listening = voiceInput.state === "recording";
  const thinking = phase === "loading";
  const face = phase === "error" ? "caring" : listening ? "curious" : "happy";

  return (
    <div className="font-rounded relative min-h-dvh overflow-hidden bg-gradient-to-b from-sky-100 via-rose-50 to-amber-50">
      <Decor />

      <div className="fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-3 px-4 pt-4">
        <button
          type="button"
          onClick={() => {
            if (voiceEnabled) stopSpeaking();
            toggleVoice();
          }}
          aria-pressed={voiceEnabled}
          aria-label={voiceEnabled ? "Rabit'in sesini kapat" : "Rabit'in sesini aç"}
          title={capabilities?.tts ? `Ses: ${capabilities.tts}` : undefined}
          className="grid h-10 w-10 place-items-center rounded-full bg-white/70 text-lg shadow-sm ring-1 ring-black/5 backdrop-blur transition hover:bg-white"
        >
          <span aria-hidden>{voiceEnabled ? "🔊" : "🔇"}</span>
        </button>

        <Progress answered={answered} />

        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            cancelListening();
            onSwitch();
          }}
          className="flex items-center gap-1.5 rounded-full bg-white/70 py-1.5 pr-3.5 pl-2 text-sm font-bold text-slate-600 shadow-sm ring-1 ring-black/5 backdrop-blur transition hover:bg-white"
        >
          <span className="text-xl" aria-hidden>
            {student.avatar}
          </span>
          {student.name} · değiştir
        </button>
      </div>

      <main className="relative mx-auto flex h-dvh min-h-[34rem] max-w-3xl flex-col items-center gap-3 px-4 pt-20 pb-5">
        <SpeechBubble key={line.id} text={line.text} thinking={thinking} onTypingChange={setTyping}>
          {voiceEnabled && !thinking && (
            <button
              type="button"
              onClick={() => void speak(line.text)}
              aria-label="Tekrar dinle"
              className="absolute -top-3 -right-3 grid h-10 w-10 place-items-center rounded-full bg-rose-100 text-lg shadow-sm ring-1 ring-rose-200 transition hover:scale-105 hover:bg-rose-200"
            >
              <span aria-hidden>{speaking ? "🔉" : "🔈"}</span>
            </button>
          )}
        </SpeechBubble>

        <ActivitySlot>
          <Bunny
            face={face}
            thinking={thinking}
            talking={(typing || speaking) && !thinking}
            className="h-full max-h-96 min-h-36 w-auto drop-shadow-[0_12px_18px_rgba(160,110,120,0.18)]"
          />
        </ActivitySlot>

        <div className="flex w-full flex-col items-center gap-3">
          {notice && (
            <p className="pop-in max-w-md rounded-2xl bg-amber-50 px-4 py-2 text-center text-sm font-bold text-amber-900 ring-1 ring-amber-200">
              {notice}
            </p>
          )}
          {lastAnswer && (
            <p
              key={lastAnswer.id}
              className="pop-in max-w-md self-center rounded-3xl rounded-br-md bg-sky-200/70 px-4 py-2 text-base font-semibold text-sky-900 sm:mr-[12%] sm:self-end"
            >
              {lastAnswer.text}
            </p>
          )}

          {phase === "start" || phase === "done" || phase === "error" ? (
            <button
              type="button"
              onClick={() => begin(phase === "error" ? answered : 0)}
              className="rounded-full bg-rose-400 px-8 py-4 text-xl font-extrabold text-white shadow-md transition hover:scale-105 hover:bg-rose-500"
            >
              {phase === "start" ? "Başlayalım! 🐰" : phase === "done" ? "Bir tur daha 🥕" : "Tekrar dene"}
            </button>
          ) : (
            <MessageInput
              disabled={phase !== "question" || !idle}
              onSend={(text) => void submit(text)}
              mic={
                canListen ? (
                  <MicButton
                    active={micOn}
                    state={voiceInput.state}
                    level={voiceInput.level}
                    disabled={phase !== "question"}
                    onClick={() => {
                      if (micOn) {
                        cancelListening();
                        pauseMic();
                        return;
                      }
                      // Rabit must be quiet, or the microphone hears her instead of the child.
                      stopSpeaking();
                      silentTurns.current = 0;
                      setNotice(null);
                      setMicOn(true);
                      void startListening();
                    }}
                  />
                ) : null
              }
            />
          )}
        </div>
      </main>
    </div>
  );
}

function Progress({ answered }: { answered: number }) {
  return (
    <div
      className="flex items-center gap-1.5 rounded-full bg-white/70 px-3 py-1.5 shadow-sm ring-1 ring-black/5 backdrop-blur"
      aria-label={`${Math.min(answered, ROUND_LENGTH)} / ${ROUND_LENGTH} soru`}
    >
      {Array.from({ length: ROUND_LENGTH }, (_, i) => (
        <span key={i} className={`text-lg transition ${i < answered ? "" : "opacity-25 grayscale"}`} aria-hidden>
          🥕
        </span>
      ))}
    </div>
  );
}
