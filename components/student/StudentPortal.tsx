"use client";

import Link from "next/link";
import { repo } from "@/lib/rabit/repo";
import { useRepoData } from "@/lib/rabit/useRepoData";
import { useDevice } from "@/lib/store";
import { Bunny } from "../child/Bunny";
import { Decor } from "./Decor";
import { StudentGame } from "./StudentGame";

/** Student portal: pick who is playing on this device, then play with Rabit. */
export default function StudentPortal() {
  const studentId = useDevice((s) => s.studentId);
  const setStudent = useDevice((s) => s.setStudent);
  const students = useRepoData("students", () => repo.listStudents());
  const student = students?.find((s) => s.id === studentId);

  if (student) return <StudentGame key={student.id} student={student} onSwitch={() => setStudent(null)} />;

  return (
    <div className="font-rounded relative min-h-dvh overflow-hidden bg-gradient-to-b from-sky-100 via-rose-50 to-amber-50">
      <Decor />
      <Link
        href="/"
        className="fixed top-4 left-4 z-20 rounded-full bg-white/70 px-3.5 py-2 text-sm font-bold text-slate-600 shadow-sm ring-1 ring-black/5 backdrop-blur transition hover:bg-white"
      >
        ← Ana sayfa
      </Link>
      <main className="relative mx-auto flex min-h-dvh max-w-2xl flex-col items-center justify-center gap-6 px-5 py-16">
        <Bunny face="happy" className="h-36 w-auto" />
        <h1 className="text-3xl font-extrabold text-slate-700">Kimsin?</h1>
        {!students ? (
          <p className="text-slate-500">Yükleniyor…</p>
        ) : (
          <div className="grid w-full grid-cols-2 gap-4 sm:grid-cols-4">
            {students.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStudent(s.id)}
                className="pop-in flex flex-col items-center gap-1 rounded-[1.75rem] bg-white px-4 py-5 shadow-[0_10px_30px_-12px_rgba(190,120,140,0.45)] ring-1 ring-rose-100 transition hover:-translate-y-1"
              >
                <span className="text-5xl" aria-hidden>
                  {s.avatar}
                </span>
                <span className="text-xl font-extrabold text-slate-700">{s.name}</span>
              </button>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
