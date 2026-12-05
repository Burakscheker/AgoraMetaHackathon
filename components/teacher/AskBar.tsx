"use client";

import { useState } from "react";

const EXAMPLES = [
  "Bu hafta kim yalnız hissetmiş olabilir?",
  "Onay bekleyen kaç cevap var?",
  "Ela için bir sonraki adım ne olabilir?",
];

type Reply = { kind: "answer" | "info" | "error"; text: string };

/**
 * "Ask about kids": the teacher asks in plain words, an agent with tool calling looks up the data
 * and can take actions. The UI posts to /api/ask ({ question, studentId }) and shows `answer`;
 * until the backend adds that route it says so instead of failing.
 */
export function AskBar({ studentId }: { studentId: string | null }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [reply, setReply] = useState<Reply | null>(null);

  const ask = async (question: string) => {
    if (!question.trim() || busy) return;
    setBusy(true);
    setReply(null);
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, studentId }),
      });
      if (res.status === 404 || res.status === 501) {
        setReply({ kind: "info", text: "Asistan henüz bağlı değil. Backend /api/ask eklendiğinde soruları buradan yanıtlayacak." });
        return;
      }
      const data = (await res.json().catch(() => null)) as { answer?: string; error?: string } | null;
      if (!res.ok || !data?.answer) throw new Error(data?.error ?? `İstek başarısız (${res.status}).`);
      setReply({ kind: "answer", text: data.answer });
      setText("");
    } catch (err) {
      setReply({ kind: "error", text: (err as Error).message || "Sunucuya ulaşılamadı." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      {reply && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm shadow-sm ring-1 ${
            reply.kind === "answer"
              ? "bg-white text-[#191919] ring-black/5"
              : reply.kind === "info"
                ? "bg-sky-50 text-sky-900 ring-sky-100"
                : "bg-red-50 text-red-900 ring-red-100"
          }`}
        >
          {reply.text}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(text);
        }}
        className="flex items-center gap-2 rounded-full bg-white p-1.5 pl-4 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.25)] ring-1 ring-black/10 focus-within:ring-2 focus-within:ring-sky-300"
      >
        <span className="text-lg" aria-hidden>
          🐰
        </span>
        <label htmlFor="ask-about-kids" className="sr-only">
          Çocuklar hakkında sor
        </label>
        <input
          id="ask-about-kids"
          value={text}
          onChange={(e) => setText(e.target.value)}
          list="ask-examples"
          placeholder="Çocuklar hakkında sor…"
          className="min-w-0 flex-1 bg-transparent py-2 text-sm text-[#191919] outline-none placeholder:text-[#999]"
        />
        <datalist id="ask-examples">
          {EXAMPLES.map((e) => (
            <option key={e} value={e} />
          ))}
        </datalist>
        <button
          type="submit"
          disabled={busy || !text.trim()}
          aria-label="Sor"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#191919] text-white transition hover:bg-black disabled:opacity-40"
        >
          {busy ? (
            <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : (
            <span aria-hidden>↵</span>
          )}
        </button>
      </form>
    </div>
  );
}
