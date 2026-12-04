"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { emotionLabel } from "@/lib/labels";
import type { Analysis } from "@/lib/schema";
import type { ChatMessage } from "@/lib/types";
import { Card, EmptyNote } from "./Card";

const POSITIVE = "#257de0";
const NEGATIVE = "#ec4647";
const NEUTRAL = "#9c9c9c";

interface Point {
  n: number;
  valence: number;
  emotion: string;
  text: string;
}

const colorFor = (v: number) => (v > 0.1 ? POSITIVE : v < -0.1 ? NEGATIVE : NEUTRAL);
const Y_TICKS: Record<number, string> = { [-1]: "Olumsuz", 0: "Nötr", 1: "Olumlu" };

export function EmotionTimeline({ analysis, childMessages }: { analysis: Analysis | null; childMessages: ChatMessage[] }) {
  const data: Point[] =
    analysis?.messages.map((m) => ({
      n: m.index + 1,
      valence: m.valence,
      emotion: m.emotion,
      text: childMessages[m.index]?.text ?? "",
    })) ?? [];

  return (
    <Card title="Duygu seyri" subtitle="Çocuğun her mesajındaki duygu değeri (−1 olumsuz … +1 olumlu)">
      {data.length === 0 ? (
        <EmptyNote>Sohbet başladığında duygu seyri burada görünecek.</EmptyNote>
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 12, right: 16, bottom: 4, left: 4 }}>
              <CartesianGrid vertical={false} stroke="#e7e7e7" />
              <XAxis
                dataKey="n"
                tickLine={false}
                axisLine={{ stroke: "#c2c2c2" }}
                tick={{ fill: "#666", fontSize: 12 }}
                tickFormatter={(n: number) => `#${n}`}
              />
              <YAxis
                domain={[-1, 1]}
                ticks={[-1, 0, 1]}
                tickLine={false}
                axisLine={false}
                width={64}
                tick={{ fill: "#666", fontSize: 12 }}
                tickFormatter={(v: number) => Y_TICKS[v] ?? ""}
              />
              <ReferenceLine y={0} stroke="#c2c2c2" />
              <Tooltip
                content={<PointTooltip />}
                cursor={{ stroke: "#c2c2c2", strokeDasharray: "3 3" }}
              />
              <Line
                type="linear"
                dataKey="valence"
                stroke="#6aabf1"
                strokeWidth={2}
                isAnimationActive={false}
                dot={(props: { cx?: number; cy?: number; payload?: Point; index?: number }) => (
                  <circle
                    key={props.index}
                    cx={props.cx}
                    cy={props.cy}
                    r={5}
                    fill={colorFor(props.payload?.valence ?? 0)}
                    stroke="#fff"
                    strokeWidth={2}
                  />
                )}
                activeDot={{ r: 7, stroke: "#fff", strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

function PointTooltip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  const p = active ? payload?.[0]?.payload : undefined;
  if (!p) return null;
  const e = emotionLabel(p.emotion);
  return (
    <div className="max-w-64 rounded-xl bg-white px-3 py-2 text-sm shadow-lg ring-1 ring-black/10">
      <p className="font-semibold text-[#191919]">
        Mesaj #{p.n} · {e.emoji} {e.tr}
      </p>
      <p className="text-[#666]">Duygu değeri: {p.valence > 0 ? "+" : ""}{p.valence.toFixed(2)}</p>
      {p.text && <p className="mt-1 line-clamp-3 text-[#191919] italic">“{p.text}”</p>}
    </div>
  );
}
