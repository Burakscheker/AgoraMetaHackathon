"use client";

import { useState } from "react";
import { repo } from "@/lib/rabit/repo";
import type { Observation, Student } from "@/lib/rabit/types";
import { Card, EmptyNote } from "./Card";
import { when } from "./format";

/** What the teacher sees in class. Glimmer weighs it together with the approved answers. */
export function Observations({ student, observations }: { student: Student; observations: Observation[] }) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!text.trim() || saving) return;
    setSaving(true);
    try {
      await repo.addObservation(student.id, text);
      setText("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card title="Gözlem ekle" subtitle="Bir sonraki değerlendirmede Glimmer bu notları da hesaba katar ve takip sorularını buna göre seçer.">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          className="space-y-3"
        >
          <label htmlFor="observation" className="sr-only">
            {student.name} için gözlem
          </label>
          <textarea
            id="observation"
            rows={3}
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Örn. "${student.name} bugün teneffüste kitaplık köşesinde tek başına oturdu."`}
            className="w-full resize-y rounded-xl bg-slate-50 px-4 py-3 text-sm text-[#191919] ring-1 ring-black/10 outline-none placeholder:text-[#999] focus:bg-white focus:ring-2 focus:ring-sky-300"
          />
          <button
            type="submit"
            disabled={!text.trim() || saving}
            className="rounded-lg bg-[#191919] px-3.5 py-2 text-sm font-medium text-white transition hover:bg-black disabled:opacity-40"
          >
            Gözlemi kaydet
          </button>
        </form>
      </Card>

      <Card title={`Gözlemler (${observations.length})`}>
        {observations.length === 0 ? (
          <EmptyNote>Henüz gözlem yok.</EmptyNote>
        ) : (
          <ul className="space-y-3">
            {observations.map((o) => (
              <li key={o.id} className="rounded-xl bg-slate-50 px-4 py-3">
                <p className="text-xs text-[#666]">{when(o.createdAt)}</p>
                <p className="mt-1 text-sm text-[#191919]">{o.text}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
