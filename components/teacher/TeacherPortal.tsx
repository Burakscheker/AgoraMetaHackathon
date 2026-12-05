"use client";

import Link from "next/link";
import { useState } from "react";
import { LEVEL_META } from "@/lib/labels";
import { repo } from "@/lib/rabit/repo";
import type { Answer, Assessment, Observation, Question, Student } from "@/lib/rabit/types";
import { useRepoData } from "@/lib/rabit/useRepoData";
import type { OverallLevel } from "@/lib/schema";
import { AskBar } from "./AskBar";
import { Card } from "./Card";
import { Findings } from "./Findings";
import { assessmentLevel, levelRank, when } from "./format";
import { History } from "./History";
import { Observations } from "./Observations";
import { ReviewQueue } from "./ReviewQueue";

type Tab = "findings" | "review" | "observations" | "history";

interface ClassData {
  students: Student[];
  answers: Answer[];
  questions: Question[];
  observations: Observation[];
  assessments: Map<string, Assessment | null>;
}

async function loadClass(): Promise<ClassData> {
  const students = await repo.listStudents();
  const [answers, questions, observations, assessments] = await Promise.all([
    repo.listAnswers(),
    Promise.all(students.map((s) => repo.listQuestions(s.id))).then((x) => x.flat()),
    Promise.all(students.map((s) => repo.listObservations(s.id))).then((x) => x.flat()),
    Promise.all(students.map(async (s) => [s.id, await repo.getAssessment(s.id)] as const)).then((x) => new Map(x)),
  ]);
  return { students, answers, questions, observations, assessments };
}

const isWaiting = (a: Answer) => a.status === "pending" || a.status === "suspicious";
/** A safety signal from Rabit's live reply outranks any assessment until the teacher rejects that answer. */
const hasAlert = (answers: Answer[], studentId: string) =>
  answers.some((a) => a.studentId === studentId && a.needsAdult && a.status !== "rejected");

export default function TeacherPortal() {
  const data = useRepoData("class", loadClass);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("findings");
  const [highlight, setHighlight] = useState<string | null>(null);

  if (!data) {
    return <div className="grid min-h-dvh place-items-center bg-[#f6f7f9] text-sm text-[#666]">Yükleniyor…</div>;
  }

  const student = data.students.find((s) => s.id === selected) ?? null;
  const questionsById = new Map(data.questions.map((q) => [q.id, q]));
  const studentsById = new Map(data.students.map((s) => [s.id, s]));
  const waitingCount = (id?: string) => data.answers.filter((a) => isWaiting(a) && (!id || a.studentId === id)).length;

  const select = (id: string | null, nextTab: Tab = "findings") => {
    setSelected(id);
    setTab(nextTab);
    setHighlight(null);
  };

  return (
    <div className="min-h-dvh bg-[#f6f7f9] font-sans">
      <header className="sticky top-0 z-20 border-b border-black/5 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-rose-100 text-xl" aria-hidden>
              🐰
            </span>
            <div>
              <h1 className="text-base leading-tight font-semibold text-[#191919]">Rabit · Öğretmen paneli</h1>
              <p className="text-xs text-[#666]">{data.students[0]?.classId ?? ""} sınıfı · Muse Glimmer</p>
            </div>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            {repo.resetDemo && (
              <button
                type="button"
                onClick={() => {
                  void repo.resetDemo?.();
                  select(null);
                }}
                className="rounded-lg bg-white px-3 py-1.5 text-sm font-medium text-[#191919] ring-1 ring-black/10 transition hover:bg-slate-50"
              >
                Demo verisini sıfırla
              </button>
            )}
            <Link
              href="/ogrenci"
              target="_blank"
              className="rounded-lg bg-rose-400 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-rose-500"
            >
              Öğrenci ekranı ↗
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-7xl gap-5 px-5 py-6 md:grid-cols-[15rem_1fr]">
        <nav aria-label="Öğrenciler" className="space-y-1.5 md:sticky md:top-20 md:self-start">
          <SideItem active={!student} onClick={() => select(null)} badge={waitingCount()}>
            <span aria-hidden>🏫</span> Sınıf geneli
          </SideItem>
          <p className="px-3 pt-3 pb-1 text-xs font-semibold tracking-wide text-[#999] uppercase">Öğrenciler</p>
          {data.students.map((s) => (
            <SideItem
              key={s.id}
              active={s.id === selected}
              onClick={() => select(s.id)}
              badge={waitingCount(s.id)}
              level={
                hasAlert(data.answers, s.id)
                  ? "urgent"
                  : data.assessments.get(s.id)
                    ? assessmentLevel(data.assessments.get(s.id))
                    : undefined
              }
            >
              <span aria-hidden>{s.avatar}</span> {s.name}
              <span className="text-xs text-[#999]">{s.age} yaş</span>
            </SideItem>
          ))}
        </nav>

        <main className="min-w-0 space-y-5 pb-28">
          {!student ? (
            <ClassOverview data={data} questions={questionsById} students={studentsById} onOpen={(id) => select(id)} />
          ) : (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-3xl shadow-sm ring-1 ring-black/5" aria-hidden>
                    {student.avatar}
                  </span>
                  <div>
                    <h2 className="text-xl font-semibold text-[#191919]">{student.name}</h2>
                    <p className="text-sm text-[#666]">{student.age} yaş · {student.classId}</p>
                  </div>
                </div>
                <Tabs
                  tab={tab}
                  onChange={(t) => {
                    setTab(t);
                    setHighlight(null);
                  }}
                  waiting={waitingCount(student.id)}
                />
              </div>

              {tab === "findings" && (
                <Findings
                  assessment={data.assessments.get(student.id) ?? null}
                  answers={data.answers.filter((a) => a.studentId === student.id)}
                  observations={data.observations.filter((o) => o.studentId === student.id)}
                  onShowAnswer={(id) => {
                    setTab("history");
                    setHighlight(id);
                  }}
                />
              )}
              {tab === "review" && (
                <ReviewQueue
                  answers={data.answers.filter((a) => a.studentId === student.id && isWaiting(a))}
                  questions={questionsById}
                  students={studentsById}
                  showStudent={false}
                />
              )}
              {tab === "observations" && (
                <Observations
                  student={student}
                  observations={data.observations
                    .filter((o) => o.studentId === student.id)
                    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))}
                />
              )}
              {tab === "history" && (
                <History
                  questions={data.questions.filter((q) => q.studentId === student.id)}
                  answers={data.answers.filter((a) => a.studentId === student.id)}
                  highlight={highlight}
                />
              )}
            </>
          )}
        </main>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#f6f7f9] via-[#f6f7f9]/90 to-transparent pt-8 pb-4">
        <div className="pointer-events-auto mx-auto max-w-3xl px-5">
          <AskBar studentId={selected} />
        </div>
      </div>
    </div>
  );
}

function SideItem({
  active,
  onClick,
  badge,
  level,
  children,
}: {
  active: boolean;
  onClick: () => void;
  badge: number;
  level?: OverallLevel;
  children: React.ReactNode;
}) {
  const meta = level && level !== "none" ? LEVEL_META[level] : null;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${
        active ? "bg-white font-semibold text-[#191919] shadow-sm ring-1 ring-black/5" : "text-[#444] hover:bg-white/70"
      }`}
    >
      <span className="flex flex-1 items-center gap-2">{children}</span>
      {meta && (
        <span
          className="grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold text-white"
          style={{ background: meta.color }}
          title={meta.tr}
        >
          <span aria-hidden>{meta.icon}</span>
          <span className="sr-only">{meta.tr}</span>
        </span>
      )}
      {badge > 0 && (
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900 tabular-nums" title="Onay bekleyen">
          {badge}
        </span>
      )}
    </button>
  );
}

const TABS: { id: Tab; label: string }[] = [
  { id: "findings", label: "Bulgular" },
  { id: "review", label: "Onay kuyruğu" },
  { id: "observations", label: "Gözlemler" },
  { id: "history", label: "Geçmiş" },
];

function Tabs({ tab, onChange, waiting }: { tab: Tab; onChange: (t: Tab) => void; waiting: number }) {
  return (
    <div role="tablist" className="flex flex-wrap gap-1 rounded-xl bg-white p-1 shadow-sm ring-1 ring-black/5">
      {TABS.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={tab === t.id}
          onClick={() => onChange(t.id)}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
            tab === t.id ? "bg-[#191919] text-white" : "text-[#444] hover:bg-slate-100"
          }`}
        >
          {t.label}
          {t.id === "review" && waiting > 0 && (
            <span className={`rounded-full px-1.5 text-xs tabular-nums ${tab === t.id ? "bg-white/20" : "bg-amber-100 text-amber-900"}`}>
              {waiting}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

function ClassOverview({
  data,
  questions,
  students,
  onOpen,
}: {
  data: ClassData;
  questions: Map<string, Question>;
  students: Map<string, Student>;
  onOpen: (id: string) => void;
}) {
  const rows = data.students
    .map((s) => {
      const mine = data.answers.filter((a) => a.studentId === s.id);
      return {
        student: s,
        approved: mine.filter((a) => a.status === "approved").length,
        waiting: mine.filter(isWaiting).length,
        last: mine[0]?.createdAt,
        level: hasAlert(data.answers, s.id) ? ("urgent" as const) : assessmentLevel(data.assessments.get(s.id)),
        assessed: Boolean(data.assessments.get(s.id)) || hasAlert(data.answers, s.id),
      };
    })
    // Students who need a look come first.
    .sort((a, b) => levelRank(b.level) - levelRank(a.level) || b.waiting - a.waiting);

  return (
    <>
      <Card title="Sınıf durumu" subtitle="Öğrenciye tıklayarak bulgularını açın">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[#666]">
                <th className="py-2 pr-3 font-medium">Öğrenci</th>
                <th className="py-2 pr-3 font-medium">Dikkat</th>
                <th className="py-2 pr-3 text-right font-medium">Onaylı</th>
                <th className="py-2 pr-3 text-right font-medium">Bekleyen</th>
                <th className="py-2 font-medium">Son cevap</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const meta = LEVEL_META[r.level];
                return (
                  <tr
                    key={r.student.id}
                    onClick={() => onOpen(r.student.id)}
                    className="cursor-pointer border-t border-black/5 transition hover:bg-slate-50"
                  >
                    <td className="py-2.5 pr-3 font-medium text-[#191919]">
                      <button type="button" className="text-left" onClick={() => onOpen(r.student.id)}>
                        {r.student.avatar} {r.student.name}
                      </button>
                    </td>
                    <td className="py-2.5 pr-3">
                      {r.assessed ? (
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${meta.bg} ${meta.text}`}>
                          <span aria-hidden>{meta.icon}</span>
                          {meta.tr}
                        </span>
                      ) : (
                        <span className="text-xs text-[#999]">Değerlendirme yok</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{r.approved}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{r.waiting || "—"}</td>
                    <td className="py-2.5 text-[#666]">{r.last ? when(r.last) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <ReviewQueue answers={data.answers.filter(isWaiting)} questions={questions} students={students} showStudent />
    </>
  );
}
