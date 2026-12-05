import type { ConcernLevel, OverallLevel } from "@/lib/schema";
import type { AnswerStatus, Assessment } from "@/lib/rabit/types";

export const STATUS_META: Record<AnswerStatus, { tr: string; icon: string; className: string }> = {
  pending: { tr: "Onay bekliyor", icon: "…", className: "bg-amber-50 text-amber-900 ring-amber-200" },
  approved: { tr: "Onaylı", icon: "✓", className: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  suspicious: { tr: "Şüpheli", icon: "?", className: "bg-orange-50 text-orange-900 ring-orange-200" },
  rejected: { tr: "Reddedildi · geçmişe eklenmez", icon: "✕", className: "bg-slate-100 text-slate-500 ring-slate-200" },
};

export function StatusBadge({ status }: { status: AnswerStatus }) {
  const m = STATUS_META[status];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${m.className}`}>
      <span aria-hidden>{m.icon}</span>
      {m.tr}
    </span>
  );
}

const RANK: Record<OverallLevel, number> = { none: 0, watch: 1, attention: 2, urgent: 3 };

export function assessmentLevel(a: Assessment | null | undefined): OverallLevel {
  if (!a) return "none";
  return a.patterns.reduce<OverallLevel>((max, p) => (RANK[p.level] > RANK[max] ? p.level : max), "none");
}

export const levelRank = (l: OverallLevel | ConcernLevel) => RANK[l];

const timeFmt = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit" });
const dateFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" });

/** "Bugün 14:20", "Dün 09:05", "3 Ara 11:40". */
export function when(iso: string): string {
  const d = new Date(iso);
  const days = Math.floor((startOfDay(new Date()) - startOfDay(d)) / 86_400_000);
  const day = days === 0 ? "Bugün" : days === 1 ? "Dün" : dateFmt.format(d);
  return `${day} ${timeFmt.format(d)}`;
}

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}
