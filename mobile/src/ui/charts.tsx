import { useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Circle, G, Line, Polygon, Polyline, Text as SvgText } from 'react-native-svg';

import { fx } from '@/engine';
import type { Metric, WhatIfRun } from '@/engine';

import { C } from './theme';

function useWidth(): [number, (e: { nativeEvent: { layout: { width: number } } }) => void] {
  const [w, setW] = useState(0);
  return [w, (e) => setW(Math.round(e.nativeEvent.layout.width))];
}

// SVG text falls back to a serif font on the web unless a family is set.
const LABEL = { fontSize: 11, fill: C.mute, fontFamily: Platform.OS === 'web' ? 'system-ui, sans-serif' : undefined } as const;

/** x-axis label for a day offset, by horizon: year, month or day. */
export function horizonLabel(h: number, t: number): string {
  const year = new Date().getFullYear();
  return h === 3650 ? String(year + Math.round(t / 365)) : h === 365 ? 'month ' + Math.round(t / 30.4) : 'day ' + Math.round(t);
}

/**
 * One "future": the dark band is the middle 50% of outcomes, the light cloud 80%, the line the median.
 * Both timelines share one y scale so they can be compared side by side. Port of the demo's draw().
 */
export function FanChart({ run, metric, timeline, baseline, height = 170 }: { run: WhatIfRun; metric: Metric; timeline: 'now' | 'neu'; baseline: number; height?: number }) {
  const [W, onLayout] = useWidth();
  const H = height;
  const L = 34,
    Rm = 8,
    Tp = 10,
    B = 24;
  const both = [...run.out.now[metric], ...run.out.neu[metric]];
  let lo = Math.min(...both.map((q) => q[0])),
    hi = Math.max(...both.map((q) => q[4]));
  const pad = (hi - lo) * 0.08;
  lo -= pad;
  hi += pad;
  const T = run.lever.h;
  const X = (t: number) => L + (t / T) * (W - L - Rm);
  const Y = (v: number) => Tp + (1 - (v - lo) / (hi - lo)) * (H - Tp - B);
  const Q = run.out[timeline][metric],
    ts = run.ts;
  const band = (a: number, b: number) =>
    ts.map((t, i) => `${X(t).toFixed(1)},${Y(Q[i][a]).toFixed(1)}`).join(' ') +
    ' ' +
    ts
      .map((t, i) => `${X(t).toFixed(1)},${Y(Q[i][b]).toFixed(1)}`)
      .reverse()
      .join(' ');
  const color = timeline === 'now' ? C.now : C.acc;
  const dec = metric === 'en' ? 0 : 1;
  const nt = W < 360 ? 3 : 5;
  const last = ts.length - 1;

  return (
    <View onLayout={onLayout} style={{ height: H }}>
      {W > 0 && (
        <Svg width={W} height={H}>
          {[0, 1, 2, 3].map((i) => {
            const v = lo + pad + (i * (hi - lo - 2 * pad)) / 3;
            return (
              <G key={`g${i}`}>
                <Line x1={L} x2={W - Rm} y1={Y(v)} y2={Y(v)} stroke={C.line} />
                <SvgText x={L - 6} y={Y(v) + 4} textAnchor="end" {...LABEL}>
                  {fx(v, dec)}
                </SvgText>
              </G>
            );
          })}
          {[...Array(nt)].map((_, i) => {
            const t = (i / (nt - 1)) * T;
            return (
              <SvgText key={`x${i}`} x={X(t)} y={H - 4} textAnchor={i === 0 ? 'start' : i === nt - 1 ? 'end' : 'middle'} {...LABEL}>
                {horizonLabel(T, t)}
              </SvgText>
            );
          })}
          <Line x1={L} x2={W - Rm} y1={Y(baseline)} y2={Y(baseline)} stroke={C.ink} strokeDasharray="3 4" opacity={0.35} />
          <Polygon points={band(0, 4)} fill={color} opacity={0.16} />
          <Polygon points={band(1, 3)} fill={color} opacity={0.28} />
          <Polyline points={ts.map((t, i) => `${X(t).toFixed(1)},${Y(Q[i][2]).toFixed(1)}`).join(' ')} fill="none" stroke={color} strokeWidth={2.2} />
          <Circle cx={X(ts[last])} cy={Y(Q[last][2])} r={4.5} fill={color} stroke={C.bg} strokeWidth={2} />
        </Svg>
      )}
    </View>
  );
}

export interface Series {
  points: [number, number][];
  color: string;
  width?: number;
  dashed?: boolean;
}

/** Plain line chart for the lab panels. */
export function LineChart({
  series,
  x,
  y,
  xTicks,
  yTicks,
  markers = [],
  height = 170,
  left = 46,
}: {
  series: Series[];
  x: [number, number];
  y: [number, number];
  xTicks: [number, string][];
  yTicks: [number, string][];
  markers?: { x: number; color: string }[];
  height?: number;
  left?: number;
}) {
  const [W, onLayout] = useWidth();
  const H = height,
    m = { l: left, r: 14, t: 8, b: 22 };
  const X = (v: number) => m.l + ((v - x[0]) / (x[1] - x[0])) * (W - m.l - m.r);
  const Y = (v: number) => H - m.b - ((v - y[0]) / (y[1] - y[0])) * (H - m.t - m.b);
  const step = W < 420 && xTicks.length > 5 ? 2 : 1;
  return (
    <View onLayout={onLayout} style={{ height: H }}>
      {W > 0 && (
        <Svg width={W} height={H}>
          {yTicks.map(([v, l]) => (
            <G key={`y${v}`}>
              <Line x1={m.l} x2={W - m.r} y1={Y(v)} y2={Y(v)} stroke={C.line} />
              <SvgText x={m.l - 6} y={Y(v) + 4} textAnchor="end" {...LABEL}>
                {l}
              </SvgText>
            </G>
          ))}
          {xTicks.map(([v, l], i) =>
            i % step ? null : (
              <SvgText key={`x${v}`} x={X(v)} y={H - 5} textAnchor="middle" {...LABEL}>
                {l}
              </SvgText>
            ),
          )}
          {markers.map((mk, i) => (
            <Line key={`m${i}`} x1={X(mk.x)} x2={X(mk.x)} y1={m.t} y2={H - m.b} stroke={mk.color} strokeDasharray="3 4" />
          ))}
          {series.map((s, i) => (
            <Polyline
              key={`s${i}`}
              points={s.points.map(([a, b]) => `${X(a).toFixed(1)},${Y(b).toFixed(1)}`).join(' ')}
              fill="none"
              stroke={s.color}
              strokeWidth={s.width ?? 2}
              strokeDasharray={s.dashed ? '4 4' : undefined}
            />
          ))}
        </Svg>
      )}
    </View>
  );
}

/** Tiny trend line for the "Your data" rows. */
export function Sparkline({ values, height = 26 }: { values: number[]; height?: number }) {
  const [W, onLayout] = useWidth();
  const lo = Math.min(...values),
    hi = Math.max(...values);
  const pts = values.map((v, i) => `${((i / Math.max(1, values.length - 1)) * W).toFixed(1)},${(height - 2 - ((v - lo) / (hi - lo || 1)) * (height - 4)).toFixed(1)}`).join(' ');
  return (
    <View onLayout={onLayout} style={{ height, flex: 1 }}>
      {W > 0 && (
        <Svg width={W} height={height}>
          <Polyline points={pts} fill="none" stroke={C.ink} strokeWidth={1.4} />
        </Svg>
      )}
    </View>
  );
}
