"use client";

import { useState } from "react";

const QUICK_REPLIES = [
  { emoji: "😊", text: "Bugün mutluyum!" },
  { emoji: "😢", text: "Biraz üzgünüm." },
  { emoji: "😠", text: "Kızgınım." },
  { emoji: "😴", text: "Çok yorgunum." },
  { emoji: "😟", text: "Biraz endişeliyim." },
];

interface MessageInputProps {
  disabled: boolean;
  onSend: (text: string) => void;
  /** Microphone button shown at the start of the input row, when speech input is available. */
  mic?: React.ReactNode;
}

export function MessageInput({ disabled, onSend, mic }: MessageInputProps) {
  const [text, setText] = useState("");

  const send = (value: string) => {
    if (disabled || !value.trim()) return;
    onSend(value);
    setText("");
  };

  return (
    <div className="w-full max-w-xl space-y-3">
      <div className="flex flex-wrap justify-center gap-2">
        {QUICK_REPLIES.map((q) => (
          <button
            key={q.text}
            type="button"
            disabled={disabled}
            onClick={() => send(q.text)}
            className="font-rounded rounded-full bg-white/80 px-3.5 py-1.5 text-sm font-bold text-slate-600 shadow-sm ring-1 ring-rose-100 transition hover:-translate-y-0.5 hover:bg-white disabled:opacity-50"
          >
            <span className="mr-1" aria-hidden>
              {q.emoji}
            </span>
            {q.text}
          </button>
        ))}
      </div>

      <form
        className="flex items-end gap-2 rounded-[1.75rem] bg-white p-2 shadow-[0_10px_30px_-12px_rgba(190,120,140,0.45)] ring-1 ring-rose-100 focus-within:ring-2 focus-within:ring-rose-300"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        {mic}
        <label htmlFor="child-message" className="sr-only">
          Pamuk&apos;a mesaj yaz
        </label>
        <textarea
          id="child-message"
          rows={1}
          maxLength={1000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(text);
            }
          }}
          placeholder={mic ? "Yaz ya da mikrofona dokun…" : "Pamuk'a bir şey yaz…"}
          className="font-rounded max-h-32 min-h-12 flex-1 resize-none bg-transparent px-4 py-3 text-lg font-semibold text-slate-700 outline-none placeholder:text-slate-400"
        />
        <button
          type="submit"
          disabled={disabled || !text.trim()}
          aria-label="Gönder"
          className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-rose-400 text-white shadow-md transition hover:scale-105 hover:bg-rose-500 disabled:scale-100 disabled:bg-rose-200"
        >
          <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden>
            <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" />
          </svg>
        </button>
      </form>
    </div>
  );
}
