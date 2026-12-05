"use client";

import { useEffect, useState } from "react";

interface SpeechBubbleProps {
  text: string;
  thinking: boolean;
  /** Called with true while letters are still appearing, false when done. */
  onTypingChange?: (typing: boolean) => void;
  children?: React.ReactNode;
}

/** The bunny's speech bubble. Remount it (via `key`) to replay the typing effect. */
export function SpeechBubble({ text, thinking, onTypingChange, children }: SpeechBubbleProps) {
  return (
    <div className="pop-in relative w-full max-w-xl rounded-[2rem] bg-white px-7 py-5 text-center shadow-[0_10px_30px_-12px_rgba(190,120,140,0.45)] ring-1 ring-rose-100">
      {thinking ? (
        <div className="flex h-9 items-center justify-center gap-2" aria-label="Rabit düşünüyor">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="typing-dot h-3 w-3 rounded-full bg-rose-300"
              style={{ animationDelay: `${i * 0.18}s` }}
            />
          ))}
        </div>
      ) : (
        <TypedText text={text} onTypingChange={onTypingChange} />
      )}
      {children}
      <span className="absolute -bottom-3 left-1/2 h-6 w-6 -translate-x-1/2 rotate-45 bg-white ring-1 ring-rose-100 [clip-path:polygon(100%_0,100%_100%,0_100%)]" />
    </div>
  );
}

function TypedText({ text, onTypingChange }: { text: string; onTypingChange?: (t: boolean) => void }) {
  const chars = Array.from(text);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    const total = Array.from(text).length;
    onTypingChange?.(true);
    let n = 0;
    const timer = setInterval(() => {
      n += 1;
      setShown(n);
      if (n >= total) {
        clearInterval(timer);
        onTypingChange?.(false);
      }
    }, 32);
    return () => {
      clearInterval(timer);
      onTypingChange?.(false);
    };
  }, [text, onTypingChange]);

  return (
    <p className="font-rounded text-xl leading-relaxed font-semibold text-slate-700 sm:text-2xl" aria-live="polite">
      <span>{chars.slice(0, shown).join("")}</span>
      <span className="invisible">{chars.slice(shown).join("")}</span>
    </p>
  );
}
