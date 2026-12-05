import { LEVEL_META } from "@/lib/labels";
import type { Analysis } from "@/lib/schema";
import { Card, EmptyNote } from "./Card";

export function ThemeChips({ analysis }: { analysis: Analysis | null }) {
  const themes = analysis?.themes ?? [];
  const max = Math.max(1, ...themes.map((t) => t.count));
  return (
    <Card title="Tekrar eden temalar" subtitle="Çocuğun en çok bahsettiği konular">
      {themes.length === 0 ? (
        <EmptyNote>Henüz tema yok.</EmptyNote>
      ) : (
        <ul className="space-y-2.5">
          {themes.map((t) => (
            <li key={t.name}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-medium text-[#191919]">{t.name}</span>
                <span className="text-[#666] tabular-nums">{t.count} mesaj</span>
              </div>
              <div className="mt-1 h-2 w-full rounded-full bg-[#f1f1f1]">
                <div className="h-full rounded-full bg-[#84b9f3]" style={{ width: `${(t.count / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function ConcernList({ analysis }: { analysis: Analysis | null }) {
  const concerns = analysis?.concerns ?? [];
  return (
    <Card title="Fark edilenler" subtitle="Kesin değil: modelin dikkatini çeken anlar ve dayanağı">
      {!analysis ? (
        <EmptyNote>Analiz bekleniyor.</EmptyNote>
      ) : concerns.length === 0 ? (
        <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-4 text-sm text-emerald-900">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-[#0aac23] text-xs font-bold text-white" aria-hidden>
            ✓
          </span>
          Bu oturumda dikkat gerektiren bir sinyal görülmedi.
        </p>
      ) : (
        <ul className="space-y-3">
          {concerns.map((c, i) => {
            const meta = LEVEL_META[c.level];
            return (
              <li key={i} className={`rounded-xl p-4 ${meta.bg}`}>
                <p className={`flex items-center gap-2 text-sm font-semibold ${meta.text}`}>
                  <span
                    className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white"
                    style={{ background: meta.color }}
                    aria-hidden
                  >
                    {meta.icon}
                  </span>
                  {meta.tr}
                </p>
                <p className="mt-2 text-sm text-[#191919]">{c.reason}</p>
                {c.evidenceQuote && (
                  <blockquote className="mt-2 border-l-2 border-black/15 pl-3 text-sm text-[#555] italic">
                    “{c.evidenceQuote}”
                  </blockquote>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {analysis && concerns.some((c) => c.level === "urgent") && (
        <p className="mt-3 rounded-xl bg-red-600 px-4 py-3 text-sm font-medium text-white">
          Acil bir sinyal var. Çocukla bugün yüz yüze konuşun; risk varsa 112 Acil Çağrı Merkezi&apos;ni arayın.
        </p>
      )}
    </Card>
  );
}

export function SummaryCard({ analysis }: { analysis: Analysis | null }) {
  return (
    <Card title="Oturum özeti ve öneriler">
      {!analysis ? (
        <EmptyNote>Analiz bekleniyor.</EmptyNote>
      ) : (
        <div className="space-y-4">
          <p className="text-[15px] leading-relaxed text-[#191919]">{analysis.summary}</p>
          {analysis.openQuestions.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-[#666]">Merak edebileceğiniz sorular</h3>
              <ul className="space-y-2">
                {analysis.openQuestions.map((q, i) => (
                  <li key={i} className="flex gap-2.5 text-sm text-[#191919]">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-amber-100 text-xs font-bold text-amber-800">
                      ?
                    </span>
                    {q}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {analysis.suggestionsForAdult.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-[#666]">Bugün çocukla nasıl konuşabilirsiniz?</h3>
              <ul className="space-y-2">
                {analysis.suggestionsForAdult.map((s, i) => (
                  <li key={i} className="flex gap-2.5 text-sm text-[#191919]">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-sky-100 text-xs font-bold text-sky-800">
                      {i + 1}
                    </span>
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
