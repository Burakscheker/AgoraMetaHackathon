"use client";

import { useState } from "react";
import { faceForEmotion } from "@/lib/labels";
import { openingLine } from "@/lib/prompts";
import { useApp } from "@/lib/store";
import { Bunny } from "./Bunny";
import { MessageInput } from "./MessageInput";
import { SpeechBubble } from "./SpeechBubble";

const OOPS = "Ah, kulaklarım bir an karıştı 🙈 Bir daha dener misin?";

export function ChildView() {
  const profile = useApp((s) => s.profile);
  const messages = useApp((s) => s.messages);
  const analysis = useApp((s) => s.analysis);
  const bunnyStatus = useApp((s) => s.bunnyStatus);
  const sendChildMessage = useApp((s) => s.sendChildMessage);
  const retryBunny = useApp((s) => s.retryBunny);
  const [typing, setTyping] = useState(false);

  const thinking = bunnyStatus === "loading";
  // An unanswered child message after a reload counts as failed too, so the retry button shows.
  const failed = bunnyStatus === "error" || (!thinking && messages.at(-1)?.role === "child");
  const lastBunny = messages.findLast((m) => m.role === "bunny");
  const lastChild = messages.findLast((m) => m.role === "child");
  const bubbleText = failed ? OOPS : (lastBunny?.text ?? openingLine(profile));
  const face = failed ? "caring" : faceForEmotion(analysis?.messages.at(-1)?.emotion);

  return (
    <div className="font-rounded relative min-h-dvh overflow-hidden bg-gradient-to-b from-sky-100 via-rose-50 to-amber-50">
      <Decor />

      <main className="relative mx-auto flex h-dvh min-h-[34rem] max-w-3xl flex-col items-center gap-3 px-4 pt-16 pb-5">
        <SpeechBubble
          key={failed ? "oops" : (lastBunny?.id ?? "opening")}
          text={bubbleText}
          thinking={thinking}
          onTypingChange={setTyping}
        >
          {failed && (
            <button
              type="button"
              onClick={() => void retryBunny()}
              className="mt-3 rounded-full bg-rose-100 px-4 py-1.5 text-sm font-bold text-rose-700 transition hover:bg-rose-200"
            >
              Tekrar dene
            </button>
          )}
        </SpeechBubble>

        <div className="flex min-h-0 w-full flex-1 items-center justify-center">
          <Bunny
            face={face}
            thinking={thinking}
            talking={typing && !thinking}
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
          <MessageInput disabled={thinking} onSend={(t) => void sendChildMessage(t)} />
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
