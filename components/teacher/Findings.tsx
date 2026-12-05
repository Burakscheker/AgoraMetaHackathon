"use client";

import { useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { emotionLabel, LEVEL_META } from "@/lib/labels";
import type { Answer, Assessment, Observation } from "@/lib/rabit/types";
import { Card, EmptyNote } from "./Card";
import { assessmentLevel, when } from "./format";

interface FindingsProps {
  assessment: Assessment | null;
  /** All of this student's answers, newest first. */
  answers: Answer[];
  observations: Observation[];
  onShowAnswer: (answerId: string) => void;
}

export function Findings({ assessment, answers, observations, onShowAnswer }: FindingsProps) {
  const approved = answers.filter((a) => a.status === "approved");
  const waiting = answers.filter((a) => a.status === "pending" || a.status === "suspicious").length;
  const level = LEVEL_META[assessmentLevel(assessment)];
  const byId = new Map(answers.map((a) => [a.id, a]));
  // Approved after the last assessment: the pipeline has not looked at them yet.
  const fresh = assessment ? approved.filter((a) => (a.reviewedAt ?? a.createdAt) > assessment.updatedAt).length : 0;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Tile label="Onaylı cevap">{approved.length}</Tile>
        <Tile label="Onay bekleyen">{waiting}</Tile>
        <Tile label="Öğretmen gözlemi">{observations.length}</Tile>
        <Tile label="Dikkat seviyesi">
          {assessment ? (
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

      {!assessment ? (
        <Card title="Glimmer değerlendirmesi">
          <EmptyNote>
            Henüz değerlendirme yok. Onayladığınız cevaplar ve gözlemleriniz biriktikçe Glimmer olası örüntüleri burada
            gösterecek.
          </EmptyNote>
        </Card>
      ) : (
        <>
          {fresh > 0 && (
            <p className="rounded-xl bg-sky-50 px-4 py-3 text-sm text-sky-900 ring-1 ring-sky-100">
              {fresh} yeni onaylı cevap bir sonraki değerlendirmeye girecek.
            </p>
          )}

          <div className="grid gap-5 lg:grid-cols-3">
            <Card title="Özet ve sonraki adım" className="lg:col-span-2">
              <div className="space-y-4">
                <p className="text-[15px] leading-relaxed text-[#191919]">{assessment.summary}</p>
                <div className="rounded-xl bg-violet-50 px-4 py-3 ring-1 ring-violet-100">
                  <p className="text-xs font-semibold tracking-wide text-violet-800 uppercase">Sonraki adım</p>
                  <p className="mt-1 text-sm text-[#191919]">{assessment.nextStep}</p>
                </div>
                {assessment.openQuestions.length > 0 && (
                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-[#666]">Merak edebileceğiniz sorular</h3>
                    <ul className="space-y-2">
                      {assessment.openQuestions.map((q, i) => (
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
              </div>
            </Card>
            <ThemeDonut themes={assessment.themes} />
          </div>

          <Card title="Olası örüntüler" subtitle="Kesin değil: Glimmer'ın dikkatini çeken noktalar ve dayandığı onaylı cevaplar">
            {assessment.patterns.length === 0 ? (
              <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-4 text-sm text-emerald-900">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[#0aac23] text-xs font-bold text-white" aria-hidden>
                  ✓
                </span>
                Şu an dikkat gerektiren bir örüntü görünmüyor.
              </p>
            ) : (
              <ul className="space-y-3">
                {assessment.patterns.map((p, i) => {
                  const meta = LEVEL_META[p.level];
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
                      <p className="mt-2 text-sm text-[#191919]">{p.text}</p>
                      <div className="mt-2 space-y-1.5">
                        {p.evidence.map((id) => {
                          const a = byId.get(id);
                          if (!a) return null;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => onShowAnswer(id)}
                              className="block w-full border-l-2 border-black/15 pl-3 text-left text-sm text-[#555] italic transition hover:border-black/40 hover:text-[#191919]"
                            >
                              “{a.transcript}” <span className="not-italic text-[#999]">· {when(a.createdAt)}</span>
                            </button>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            {assessment.patterns.some((p) => p.level === "urgent") && (
              <p className="mt-3 rounded-xl bg-red-600 px-4 py-3 text-sm font-medium text-white">
                Acil bir sinyal var. Çocukla bugün yüz yüze konuşun, okul rehberlik servisine haber verin; risk varsa 112&apos;yi
                arayın.
              </p>
            )}
          </Card>

          <ValenceLollipop answers={approved} onShowAnswer={onShowAnswer} />

          <p className="text-xs text-[#999]">
            Glimmer ({assessment.model}) · son güncelleme {when(assessment.updatedAt)} · Reddedilen ve şüpheli cevaplar
            analize girmez.
          </p>
        </>
      )}
    </div>
  );
}

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5">
      <p className="text-sm text-[#666]">{label}</p>
      <div className="mt-2 text-2xl font-semibold text-[#191919] tabular-nums">{children}</div>
    </div>
  );
}

// Categorical slots 1-5 in fixed order (dataviz reference palette); a sixth theme folds into "Diğer".
const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"];
const OTHER = "#9c9c9c";

function ThemeDonut({ themes }: { themes: Assessment["themes"] }) {
  const top = themes.slice(0, SERIES.length);
  const rest = themes.slice(SERIES.length).reduce((n, t) => n + t.count, 0);
  const data = [
    ...top.map((t, i) => ({ ...t, color: SERIES[i] })),
    ...(rest > 0 ? [{ name: "Diğer", count: rest, color: OTHER }] : []),
  ];
  const total = data.reduce((n, d) => n + d.count, 0);

  return (
    <Card title="Konuşulan temalar" subtitle="Onaylı cevaplarda geçen konular">
      {data.length === 0 ? (
        <EmptyNote>Henüz tema yok.</EmptyNote>
      ) : (
        <div>
          <div className="relative mx-auto h-40 w-40">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  dataKey="count"
                  nameKey="name"
                  innerRadius="62%"
                  outerRadius="100%"
                  stroke="#fff"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {data.map((d) => (
                    <Cell key={d.name} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip
                  content={({ active, payload }) => {
                    const d = active ? (payload?.[0]?.payload as (typeof data)[number] | undefined) : undefined;
                    if (!d) return null;
                    return (
                      <div className="rounded-xl bg-white px-3 py-2 text-sm shadow-lg ring-1 ring-black/10">
                        <span className="font-semibold text-[#191919]">{d.name}</span>
                        <span className="text-[#666]"> · {d.count} cevap</span>
                      </div>
                    );
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="text-2xl font-semibold text-[#191919] tabular-nums">{total}</p>
                <p className="text-xs text-[#666]">toplam</p>
              </div>
            </div>
          </div>
          <ul className="mt-4 space-y-1.5">
            {data.map((d) => (
              <li key={d.name} className="flex items-center gap-2 text-sm">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.color }} aria-hidden />
                <span className="flex-1 text-[#191919]">{d.name}</span>
                <span className="text-[#666] tabular-nums">{d.count}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

// Diverging pair with a gray midpoint: blue for positive, red for negative.
const POSITIVE = "#257de0";
const NEGATIVE = "#ec4647";
const NEUTRAL = "#9c9c9c";
const tone = (v: number) => (v > 0.1 ? POSITIVE : v < -0.1 ? NEGATIVE : NEUTRAL);

const W = 640;
const H = 200;
const PAD = { top: 16, right: 16, bottom: 28, left: 64 };

/** One lollipop per approved answer: how positive or negative it sounded, in the order it was given. */
function ValenceLollipop({ answers, onShowAnswer }: { answers: Answer[]; onShowAnswer: (id: string) => void }) {
  const points = answers.filter((a) => a.signal).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const [hover, setHover] = useState<number | null>(null);

  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  // Inset so the first and last stems clear the axis labels and the card edge.
  const inset = 28;
  const x = (i: number) =>
    PAD.left + inset + (points.length === 1 ? plotW / 2 - inset : (i * (plotW - 2 * inset)) / (points.length - 1));
  const y = (v: number) => PAD.top + ((1 - v) / 2) * plotH;
  const hovered = hover === null ? undefined : points[hover];

  return (
    <Card title="Cevaplardaki duygu" subtitle="Her onaylı cevabın tahmini duygu değeri (−1 olumsuz … +1 olumlu); kaba bir tahmindir">
      {points.length === 0 ? (
        <EmptyNote>Onaylı cevaplar analiz edildikçe burada görünecek.</EmptyNote>
      ) : (
        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Cevaplara göre duygu değeri">
            {[-1, 0, 1].map((v) => (
              <g key={v}>
                <line
                  x1={PAD.left}
                  x2={W - PAD.right}
                  y1={y(v)}
                  y2={y(v)}
                  stroke={v === 0 ? "#c2c2c2" : "#eeeeee"}
                  strokeWidth={1}
                />
                <text x={PAD.left - 10} y={y(v)} dy="0.35em" textAnchor="end" fontSize={12} fill="#666">
                  {v === 1 ? "Olumlu" : v === 0 ? "Nötr" : "Olumsuz"}
                </text>
              </g>
            ))}
            {points.map((a, i) => {
              const v = a.signal!.valence;
              const active = hover === i;
              return (
                <g
                  key={a.id}
                  onMouseEnter={() => setHover(i)}
                  onMouseLeave={() => setHover(null)}
                  onClick={() => onShowAnswer(a.id)}
                  className="cursor-pointer"
                >
                  {/* Hit target wider than the mark. */}
                  <rect x={x(i) - 16} y={PAD.top} width={32} height={plotH} fill="transparent" />
                  <line x1={x(i)} x2={x(i)} y1={y(0)} y2={y(v)} stroke={tone(v)} strokeWidth={2} strokeLinecap="round" />
                  <circle cx={x(i)} cy={y(v)} r={active ? 8 : 6} fill={tone(v)} stroke="#fff" strokeWidth={2} />
                  <text x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} fill="#666">
                    #{i + 1}
                  </text>
                </g>
              );
            })}
          </svg>
          {hovered && hover !== null && (
            <div
              className="pointer-events-none absolute z-10 w-64 -translate-x-1/2 rounded-xl bg-white px-3 py-2 text-sm shadow-lg ring-1 ring-black/10"
              style={{ left: `${(x(hover) / W) * 100}%`, top: 0 }}
            >
              <p className="font-semibold text-[#191919]">
                #{hover + 1} · {emotionLabel(hovered.signal!.emotion).emoji} {emotionLabel(hovered.signal!.emotion).tr}
              </p>
              <p className="text-[#666]">
                {when(hovered.createdAt)} · {hovered.signal!.valence > 0 ? "+" : ""}
                {hovered.signal!.valence.toFixed(1)}
              </p>
              <p className="mt-1 line-clamp-3 text-[#191919] italic">“{hovered.transcript}”</p>
            </div>
          )}
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-[#666]">
            {[
              [POSITIVE, "Olumlu"],
              [NEUTRAL, "Nötr"],
              [NEGATIVE, "Olumsuz"],
            ].map(([c, l]) => (
              <span key={l} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} aria-hidden />
                {l}
              </span>
            ))}
          </div>
          <ul className="sr-only">
            {points.map((a, i) => (
              <li key={a.id}>
                Cevap {i + 1}: {emotionLabel(a.signal!.emotion).tr}, {a.signal!.valence.toFixed(1)}. {a.transcript}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
