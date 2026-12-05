import { emotionLabel, LEVEL_META } from "@/lib/labels";
import { overallLevel, type Analysis } from "@/lib/schema";

interface KpiTilesProps {
  analysis: Analysis | null;
  childMessages: number;
}

export function KpiTiles({ analysis, childMessages }: KpiTilesProps) {
  const mood = emotionLabel(analysis?.overallMood);
  const level = LEVEL_META[overallLevel(analysis)];
  const score = analysis?.wellbeingScore;

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <Tile label="Genel duygu durumu">
        {analysis ? (
          <span className="flex items-center gap-2">
            <span className="text-3xl" aria-hidden>
              {mood.emoji}
            </span>
            {mood.tr}
          </span>
        ) : (
          "—"
        )}
      </Tile>

      <Tile label="İyi oluş tahmini" hint="kaba tahmin, 50 nötr">
        {score === undefined ? (
          "—"
        ) : (
          <div>
            <span>
              {score}
              <span className="text-base font-normal text-[#666]"> / 100</span>
            </span>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#e7e7e7]">
              <div className="h-full rounded-full bg-[#257de0]" style={{ width: `${score}%` }} />
            </div>
          </div>
        )}
      </Tile>

      <Tile label="Çocuk mesajı">{childMessages}</Tile>

      <Tile label="Dikkat seviyesi">
        {analysis ? (
          <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-lg ${level.bg} ${level.text}`}>
            <span
              className="grid h-6 w-6 place-items-center rounded-full text-sm font-bold text-white"
              style={{ background: level.color }}
              aria-hidden
            >
              {level.icon}
            </span>
            {level.tr}
          </span>
        ) : (
          "—"
        )}
      </Tile>
    </div>
  );
}

function Tile({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5">
      <p className="text-sm text-[#666]">
        {label}
        {hint && <span className="ml-1 text-xs text-[#999]">({hint})</span>}
      </p>
      <div className="mt-2 text-2xl font-semibold text-[#191919]">{children}</div>
    </div>
  );
}
