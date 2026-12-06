import { useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Circle, G, Line, Polygon, Polyline, Text as SvgText } from 'react-native-svg';

import { C } from './theme';

function useWidth(): [number, (e: { nativeEvent: { layout: { width: number } } }) => void] {
  const [w, setW] = useState(0);
  return [w, (e) => setW(Math.round(e.nativeEvent.layout.width))];
}

// SVG text falls back to a serif font on the web unless a family is set.
const LABEL = { fontSize: 11, fill: C.mute, fontFamily: Platform.OS === 'web' ? 'system-ui, sans-serif' : undefined } as const;

/** "Today", "10 days", "2 months", "1 year": a day offset on a 30-, 90- or 365-day axis. */
export function horizonLabel(horizon: number, t: number): string {
  if (t === 0) return 'Today';
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  if (horizon <= 31) return plural(Math.round(t), 'day');
  if (t >= 360) return '1 year';
  return plural(Math.round(t / 30.4), 'month');
}

/**
 * A range of futures: the median line, the middle 50% (dark band) and 80% (light band), with today's
 * score dashed. `q` holds the 10/25/50/75/90th percentiles at each of `days`; `lo`/`hi` are shared by
 * the charts being compared, so their bands line up.
 */
export function FanChart({
  days,
  q,
  color,
  lo,
  hi,
  baseline,
  height = 170,
}: {
  days: readonly number[];
  q: readonly (readonly number[])[];
  color: string;
  lo: number;
  hi: number;
  baseline: number;
  height?: number;
}) {
  const [W, onLayout] = useWidth();
  const H = height;
  const [L, Rm, Tp, B] = [34, 8, 10, 24];
  const T = days[days.length - 1] || 1;
  const X = (t: number) => L + (t / T) * (W - L - Rm);
  const Y = (v: number) => Tp + (1 - (v - lo) / (hi - lo || 1)) * (H - Tp - B);
  const band = (a: number, b: number) =>
    [...days.map((t, i) => `${X(t).toFixed(1)},${Y(q[i][a]).toFixed(1)}`), ...days.map((t, i) => `${X(t).toFixed(1)},${Y(q[i][b]).toFixed(1)}`).reverse()].join(' ');
  const last = days.length - 1;
  return (
    <View onLayout={onLayout} style={{ height: H }}>
      {W > 0 && q.length > 0 ? (
        <Svg width={W} height={H}>
          {[0, 1, 2, 3].map((i) => {
            const v = lo + (i * (hi - lo)) / 3;
            return (
              <G key={`g${i}`}>
                <Line x1={L} x2={W - Rm} y1={Y(v)} y2={Y(v)} stroke={C.line} />
                <SvgText x={L - 6} y={Y(v) + 4} textAnchor="end" {...LABEL}>
                  {Math.round(v)}
                </SvgText>
              </G>
            );
          })}
          {[0, 1, 2, 3].map((i) => {
            const t = (i / 3) * T;
            return (
              <SvgText key={`x${i}`} x={X(t)} y={H - 4} textAnchor={i === 0 ? 'start' : i === 3 ? 'end' : 'middle'} {...LABEL}>
                {horizonLabel(T, t)}
              </SvgText>
            );
          })}
          <Line x1={L} x2={W - Rm} y1={Y(baseline)} y2={Y(baseline)} stroke={C.ink} strokeDasharray="3 4" opacity={0.35} />
          <Polygon points={band(0, 4)} fill={color} opacity={0.16} />
          <Polygon points={band(1, 3)} fill={color} opacity={0.3} />
          <Polyline points={days.map((t, i) => `${X(t).toFixed(1)},${Y(q[i][2]).toFixed(1)}`).join(' ')} fill="none" stroke={color} strokeWidth={2.2} />
          <Circle cx={X(days[last])} cy={Y(q[last][2])} r={4.5} fill={color} stroke={C.bg} strokeWidth={2} />
        </Svg>
      ) : null}
    </View>
  );
}

export interface Series {
  points: [number, number][];
  color: string;
  width?: number;
  dashed?: boolean;
  /** Mark the last point, e.g. today's score. */
  dot?: boolean;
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
          {series.map((s, i) =>
            s.dot && s.points.length ? (
              <Circle key={`d${i}`} cx={X(s.points[s.points.length - 1][0])} cy={Y(s.points[s.points.length - 1][1])} r={5} fill={s.color} stroke={C.bg} strokeWidth={2} />
            ) : null,
          )}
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
