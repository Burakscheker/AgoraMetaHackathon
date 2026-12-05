import { useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Circle, G, Line, Polyline, Text as SvgText } from 'react-native-svg';

import { C } from './theme';

function useWidth(): [number, (e: { nativeEvent: { layout: { width: number } } }) => void] {
  const [w, setW] = useState(0);
  return [w, (e) => setW(Math.round(e.nativeEvent.layout.width))];
}

// SVG text falls back to a serif font on the web unless a family is set.
const LABEL = { fontSize: 11, fill: C.mute, fontFamily: Platform.OS === 'web' ? 'system-ui, sans-serif' : undefined } as const;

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
