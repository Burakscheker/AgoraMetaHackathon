import type { ReactNode } from 'react';
import { Platform } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import { C } from './theme';

/** Line icons from the design: 24×24, round caps, drawn with the current stroke color. */
const GLYPHS = {
  home: <Path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z" />,
  food: <Path d="M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3M17.5 21V3c-2 1.2-3.5 3.6-3.5 6.5V14h3.5" />,
  workout: <Path d="M6.5 6v12M17.5 6v12M3.5 9v6M20.5 9v6M6.5 12h11" />,
  friends: (
    <>
      <Circle cx={9} cy={8} r={3.5} />
      <Path d="M2.5 20.5a6.5 6.5 0 0 1 13 0M15.5 4.6a3.5 3.5 0 0 1 0 6.8M17.5 14.2a6.5 6.5 0 0 1 4 6.3" />
    </>
  ),
  /** Settings (profile and preferences). */
  sliders: (
    <>
      <Path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <Circle cx={16} cy={7} r={2} />
      <Circle cx={10} cy={17} r={2} />
    </>
  ),
  /** A document: the lab PDF. */
  file: (
    <>
      <Path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
      <Path d="M14 3v5h5M9 13h6M9 17h4" />
    </>
  ),
  /** Open a chart full size. */
  expand: <Path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />,
  check: <Path d="m6 12.75 3.75 3.75L18 8.25" />,
  lock: (
    <>
      <Rect x={5.25} y={10.5} width={13.5} height={9.75} rx={2.25} />
      <Path d="M8.25 10.5V7.5a3.75 3.75 0 0 1 7.5 0v3" />
    </>
  ),
  plus: <Path d="M12 5v14M5 12h14" />,
  minus: <Path d="M5 12h14" />,
  chevronRight: <Path d="m9 6 6 6-6 6" />,
  chevronLeft: <Path d="m15 6-6 6 6 6" />,
  close: <Path d="M6 6l12 12M18 6 6 18" />,
  camera: (
    <>
      <Path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
      <Circle cx={12} cy={13.5} r={3.5} />
    </>
  ),
  /** Photo library. */
  image: (
    <>
      <Rect x={3} y={4} width={18} height={16} rx={2} />
      <Circle cx={8.5} cy={9.5} r={1.5} />
      <Path d="m21 16-5-5-9 9" />
    </>
  ),
  copy: (
    <>
      <Rect x={9} y={9} width={11} height={11} rx={2} />
      <Path d="M5 15V5a2 2 0 0 1 2-2h8" />
    </>
  ),
  share: <Path d="M12 3v12M8 7l4-4 4 4M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" />,
  qr: <Path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2M18 18h2v2h-2M14 18v2" />,
  send: <Path d="M4 12 20 4l-6 16-3-7z" />,
  /** Streaks. */
  flame: <Path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-4 2.5-5.5.5 1.5 1 2.5 1.5 3 .5-2.5 1-5 1-7.5z" />,
  bell: <Path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0" />,
  phone: (
    <>
      <Rect x={7} y={3} width={10} height={18} rx={2} />
      <Path d="M11 18h2" />
    </>
  ),
  search: (
    <>
      <Circle cx={11} cy={11} r={6.5} />
      <Path d="m16 16 4 4" />
    </>
  ),
  trash: <Path d="M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13" />,
  edit: <Path d="M4 20h4L19 9l-4-4L4 16z" />,
  info: (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 11v5M12 8h.01" />
    </>
  ),
  /** The assistant. */
  sparkle: <Path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />,
  /** A medal: badges. */
  medal: (
    <>
      <Circle cx={12} cy={15} r={5} />
      <Path d="M8.5 11 6 3h4l2 5 2-5h4l-2.5 8" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type GlyphName = keyof typeof GLYPHS;

/** Icons are decoration: the button around them carries the label. The web build needs aria-hidden, native the RN props. */
/** Hides a decorative Svg from screen readers; react-native-svg passes native-only props straight to the DOM on web. */
export const SVG_HIDDEN = Platform.OS === 'web' ? { 'aria-hidden': true } : { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' as const };

export function Glyph({ name, size = 24, color = C.ink, strokeWidth = 1.8 }: { name: GlyphName; size?: number; color?: string; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...SVG_HIDDEN}>
      <G fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
        {GLYPHS[name]}
      </G>
    </Svg>
  );
}
