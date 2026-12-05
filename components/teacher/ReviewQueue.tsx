"use client";

import { useEffect } from "react";
import { repo } from "@/lib/rabit/repo";
import type { Answer, Question, ReviewDecision, Student } from "@/lib/rabit/types";
import { Card, EmptyNote } from "./Card";
import { when } from "./format";

interface ReviewQueueProps {
  /** Pending and suspicious answers, newest first. */
  answers: Answer[];
  questions: Map<string, Question>;
  students: Map<string, Student>;
  /** Class view: name the student on each card. */
  showStudent: boolean;
}

const review = (id: string, decision: ReviewDecision) => void repo.reviewAnswer(id, decision);

/** The teacher checks each transcript before it reaches the history and Glimmer's analysis. */
export function ReviewQueue({ answers, questions, students, showStudent }: ReviewQueueProps) {
  // Oldest first, except safety signals, which jump the queue.
  const pending = answers
    .filter((a) => a.status === "pending")
    .reverse()
    .sort((a, b) => Number(b.needsAdult ?? false) - Number(a.needsAdult ?? false));
  const suspicious = answers.filter((a) => a.status === "suspicious");
  const first = pending[0];

  // Keyboard shortcuts act on the first card: O approve, R reject, Ş (or S) suspicious.
  useEffect(() => {
    if (!first) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || t.closest("input, textarea, [contenteditable]")) return;
      const key = e.key.toLocaleLowerCase("tr");
      const decision: ReviewDecision | null =
        key === "o" ? "approved" : key === "r" ? "rejected" : key === "ş" || key === "s" ? "suspicious" : null;
      if (!decision) return;
      e.preventDefault();
      review(first.id, decision);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [first]);

  return (
    <div className="space-y-5">
      <Card
        title={`Onay bekleyen cevaplar (${pending.length})`}
        subtitle="Konuşmadan yazıya çeviri hata yapabilir. Yalnızca onayladığınız cevaplar geçmişe ve analize girer."
      >
        {pending.length === 0 ? (
          <EmptyNote>Bekleyen cevap yok. Çocuklar Rabit&apos;le konuştukça burada belirir.</EmptyNote>
        ) : (
          <ul className="space-y-3">
            {pending.map((a, i) => (
              <AnswerCard
                key={a.id}
                answer={a}
                question={questions.get(a.questionId)}
                student={showStudent ? students.get(a.studentId) : undefined}
                focused={i === 0}
                actions={
                  <>
                    <ActionButton kind="approve" shortcut={i === 0 ? "O" : undefined} onClick={() => review(a.id, "approved")} />
                    <ActionButton kind="suspicious" shortcut={i === 0 ? "Ş" : undefined} onClick={() => review(a.id, "suspicious")} />
                    <ActionButton kind="reject" shortcut={i === 0 ? "R" : undefined} onClick={() => review(a.id, "rejected")} />
                  </>
                }
              />
            ))}
          </ul>
        )}
      </Card>

      {suspicious.length > 0 && (
        <Card title={`Şüpheli · yeniden inceleme bekliyor (${suspicious.length})`} subtitle="Emin olamadığınız cevaplar. Analize girmezler.">
          <ul className="space-y-3">
            {suspicious.map((a) => (
              <AnswerCard
                key={a.id}
                answer={a}
                question={questions.get(a.questionId)}
                student={showStudent ? students.get(a.studentId) : undefined}
                actions={
                  <>
                    <ActionButton kind="approve" onClick={() => review(a.id, "approved")} />
                    <ActionButton kind="reject" onClick={() => review(a.id, "rejected")} />
                  </>
                }
              />
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function AnswerCard({
  answer,
  question,
  student,
  focused = false,
  actions,
}: {
  answer: Answer;
  question?: Question;
  student?: Student;
  focused?: boolean;
  actions: React.ReactNode;
}) {
  return (
    <li
      className={`rounded-xl p-4 ring-1 ${
        answer.needsAdult ? "bg-red-50 ring-red-300" : focused ? "bg-sky-50/60 ring-sky-200" : "bg-slate-50 ring-black/5"
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#666]">
        {student && (
          <span className="font-semibold text-[#191919]">
            {student.avatar} {student.name}
          </span>
        )}
        <span>{when(answer.createdAt)}</span>
        {question && <span className="rounded bg-white px-1.5 py-0.5 ring-1 ring-black/5">{question.kind === "followup" ? "Takip" : "Keşif"}</span>}
      </div>
      {answer.needsAdult && (
        <p className="mt-2 rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white">
          ‼ Güvenlik sinyali olabilir. Rabit çocuğu bir yetişkine anlatmaya yönlendirdi. Bugün çocukla yüz yüze konuşun ve okul
          rehberlik servisine haber verin.
        </p>
      )}
      {question && <p className="mt-2 text-sm text-[#666]">🐰 {question.text}</p>}
      <p className="mt-1 text-[15px] font-medium text-[#191919]">“{answer.transcript}”</p>
      <div className="mt-3 flex flex-wrap gap-2">{actions}</div>
    </li>
  );
}

const ACTIONS = {
  approve: { label: "Onayla", className: "bg-[#191919] text-white hover:bg-black" },
  suspicious: { label: "Şüpheli", className: "bg-white text-orange-800 ring-1 ring-orange-200 hover:bg-orange-50" },
  reject: { label: "Reddet", className: "bg-white text-slate-600 ring-1 ring-black/10 hover:bg-slate-100" },
};

function ActionButton({ kind, shortcut, onClick }: { kind: keyof typeof ACTIONS; shortcut?: string; onClick: () => void }) {
  const a = ACTIONS[kind];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-keyshortcuts={shortcut}
      className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition ${a.className}`}
    >
      {a.label}
      {shortcut && <kbd className="rounded bg-black/10 px-1.5 font-sans text-[11px] opacity-80">{shortcut}</kbd>}
    </button>
  );
}
