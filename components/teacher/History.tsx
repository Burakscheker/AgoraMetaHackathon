"use client";

import { useEffect, useRef } from "react";
import type { Answer, Question } from "@/lib/rabit/types";
import { Card, EmptyNote } from "./Card";
import { StatusBadge, when } from "./format";

interface HistoryProps {
  questions: Question[];
  answers: Answer[];
  /** Answer to scroll to and highlight, e.g. after clicking a pattern's evidence. */
  highlight: string | null;
}

/** Every question Rabit asked this student and what came back, newest first. */
export function History({ questions, answers, highlight }: HistoryProps) {
  const sorted = [...questions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const target = useRef<HTMLLIElement>(null);

  useEffect(() => {
    target.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlight]);

  return (
    <Card title="Soru ve cevap geçmişi" subtitle="Reddedilen cevaplar burada görünür ama geçmişe ve analize eklenmez">
      {sorted.length === 0 ? (
        <EmptyNote>Rabit bu öğrenciye henüz soru sormadı.</EmptyNote>
      ) : (
        <ol className="relative space-y-4 border-l-2 border-slate-100 pl-5">
          {sorted.map((q) => {
            const replies = answers.filter((a) => a.questionId === q.id);
            return (
              <li key={q.id} className="relative">
                <span
                  aria-hidden
                  className={`absolute top-1.5 -left-[27px] h-3 w-3 rounded-full ring-4 ring-white ${
                    q.kind === "followup" ? "bg-violet-400" : "bg-sky-400"
                  }`}
                />
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#666]">
                  <span>{when(q.createdAt)}</span>
                  <span className={`rounded px-1.5 py-0.5 font-semibold ${q.kind === "followup" ? "bg-violet-50 text-violet-800" : "bg-sky-50 text-sky-800"}`}>
                    {q.kind === "followup" ? "Takip sorusu" : "Keşif sorusu"}
                  </span>
                </div>
                <p className="mt-1 text-sm font-medium text-[#191919]">🐰 {q.text}</p>
                {q.reason && <p className="mt-0.5 text-xs text-[#666] italic">Neden soruldu: {q.reason}</p>}
                {replies.length === 0 ? (
                  <p className="mt-2 text-sm text-[#999]">Henüz cevaplanmadı.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {replies.map((a) => (
                      <li
                        key={a.id}
                        ref={a.id === highlight ? target : undefined}
                        className={`rounded-xl px-3 py-2 transition ${
                          a.id === highlight ? "bg-amber-50 ring-2 ring-amber-300" : "bg-slate-50"
                        }`}
                      >
                        <p className={`text-sm ${a.status === "rejected" ? "text-[#999] line-through" : "text-[#191919]"}`}>
                          “{a.transcript}”
                        </p>
                        <div className="mt-1">
                          <StatusBadge status={a.status} />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
