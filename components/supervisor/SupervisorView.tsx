"use client";

import { useMemo } from "react";
import { useApp } from "@/lib/store";
import { BUNNY_NAME } from "@/lib/types";
import { EmotionTimeline } from "./EmotionTimeline";
import { ConcernList, SummaryCard, ThemeChips } from "./Insights";
import { KpiTiles } from "./KpiTiles";
import { ProfileForm } from "./ProfileForm";
import { Transcript } from "./Transcript";

export function SupervisorView() {
  const profile = useApp((s) => s.profile);
  const messages = useApp((s) => s.messages);
  const analysis = useApp((s) => s.analysis);
  const analysisModel = useApp((s) => s.analysisModel);
  const analyzedCount = useApp((s) => s.analyzedCount);
  const status = useApp((s) => s.analysisStatus);
  const error = useApp((s) => s.analysisError);
  const runAnalysis = useApp((s) => s.runAnalysis);
  const loadDemo = useApp((s) => s.loadDemo);
  const resetSession = useApp((s) => s.resetSession);

  const childMessages = useMemo(() => messages.filter((m) => m.role === "child"), [messages]);
  const stale = analysis !== null && analyzedCount < childMessages.length;

  return (
    <div className="min-h-dvh bg-[#f6f7f9] font-sans">
      <header className="sticky top-0 z-10 border-b border-black/5 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3 pr-48">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-rose-100 text-xl" aria-hidden>
              🐰
            </span>
            <div>
              <h1 className="text-base leading-tight font-semibold text-[#191919]">{BUNNY_NAME} · Supervisor Paneli</h1>
              <p className="text-xs text-[#666]">
                {profile.name ? `${profile.name}, ${profile.age} yaş` : `${profile.age} yaş`} · {modelLabel(analysisModel)}
              </p>
            </div>
          </div>
          <StatusPill status={status} stale={stale} hasAnalysis={analysis !== null} />
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-5 py-6">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void runAnalysis()}
            disabled={childMessages.length === 0 || status === "loading"}
            className="rounded-lg bg-[#191919] px-3.5 py-2 text-sm font-medium text-white transition hover:bg-black disabled:opacity-40"
          >
            Analizi yenile
          </button>
          <button
            type="button"
            onClick={loadDemo}
            className="rounded-lg bg-white px-3.5 py-2 text-sm font-medium text-[#191919] ring-1 ring-black/10 transition hover:bg-slate-50"
          >
            Demo verisi yükle
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Bu oturumdaki tüm mesajlar ve analiz silinsin mi?")) resetSession();
            }}
            className="rounded-lg px-3.5 py-2 text-sm font-medium text-red-700 transition hover:bg-red-50"
          >
            Oturumu sıfırla
          </button>
        </div>

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900 ring-1 ring-red-200">
            <strong className="font-semibold">Analiz alınamadı:</strong> {error}
            {analysis && " Son başarılı analiz gösteriliyor."}
          </p>
        )}

        <KpiTiles analysis={analysis} childMessages={childMessages.length} />

        <div className="grid gap-5 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <EmotionTimeline analysis={analysis} childMessages={childMessages} />
          </div>
          <div className="space-y-5">
            <ProfileForm />
            <ThemeChips analysis={analysis} />
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <ConcernList analysis={analysis} />
          <SummaryCard analysis={analysis} />
        </div>

        <Transcript messages={messages} analysis={analysis} childName={profile.name} />

        <p className="pb-4 text-center text-xs text-[#888]">
          Bu bir tanı aracı değildir; yetişkinin gözlemine destek olur. Endişeniz varsa bir uzmana danışın.
        </p>
      </main>
    </div>
  );
}

function modelLabel(model: string | null): string {
  if (!model) return "Henüz analiz yok";
  if (model === "demo") return "Demo verisi";
  return `Analiz: ${model.split("/").pop()}`;
}

function StatusPill({ status, stale, hasAnalysis }: { status: string; stale: boolean; hasAnalysis: boolean }) {
  if (status === "loading") {
    return (
      <span className="inline-flex items-center gap-2 rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-800">
        <span className="h-3 w-3 animate-spin rounded-full border-2 border-sky-300 border-t-sky-700" aria-hidden />
        Model analiz ediyor…
      </span>
    );
  }
  if (stale) {
    return <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900">Yeni mesajlar analiz edilmedi</span>;
  }
  if (hasAnalysis) {
    return <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800">✓ Analiz güncel</span>;
  }
  return null;
}
