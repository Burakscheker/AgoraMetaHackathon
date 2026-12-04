import { emotionLabel } from "@/lib/labels";
import type { Analysis } from "@/lib/schema";
import { BUNNY_NAME, type ChatMessage } from "@/lib/types";
import { Card, EmptyNote } from "./Card";

const time = (ts: number) => new Date(ts).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });

export function Transcript({
  messages,
  analysis,
  childName,
}: {
  messages: ChatMessage[];
  analysis: Analysis | null;
  childName: string;
}) {
  const byIndex = new Map(analysis?.messages.map((m) => [m.index, m]));
  let childIdx = 0;

  return (
    <Card title="Konuşma dökümü" subtitle="Her çocuk mesajının yanında modelin okuduğu duygu">
      {messages.length === 0 ? (
        <EmptyNote>Henüz mesaj yok.</EmptyNote>
      ) : (
        <ol className="max-h-[28rem] space-y-2 overflow-y-auto pr-1">
          {messages.map((m) => {
            const isChild = m.role === "child";
            const idx = isChild ? childIdx++ : -1;
            const a = isChild ? byIndex.get(idx) : undefined;
            const e = a ? emotionLabel(a.emotion) : null;
            return (
              <li key={m.id} className={`flex gap-3 rounded-xl px-3 py-2 ${isChild ? "bg-sky-50" : ""}`}>
                <span className="w-14 shrink-0 pt-0.5 text-xs text-[#999] tabular-nums">{time(m.ts)}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#666]">
                    {isChild ? `${childName || "Çocuk"} · #${idx + 1}` : `🐰 ${BUNNY_NAME}`}
                  </p>
                  <p className={`text-sm ${isChild ? "text-[#191919]" : "text-[#555]"}`}>{m.text}</p>
                </div>
                {isChild && (
                  <span className="shrink-0 self-center rounded-full bg-white px-2.5 py-1 text-xs font-medium text-[#191919] ring-1 ring-black/10">
                    {e ? `${e.emoji} ${e.tr}` : "…"}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
