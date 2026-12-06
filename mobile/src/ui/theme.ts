import { Platform } from 'react-native';
import type { TextStyle } from 'react-native';

/**
 * Agora's palette: black, grays and white with one yellow accent (the final canvas design).
 * The old keys (bg, soft, ink, mute, faint, line, acc, now) keep working for older screens.
 */
export const C = {
  /** Page background. */
  bg: '#F7F7F4',
  /** Cards, inputs, the tab bar. */
  card: '#FFFFFF',
  white: '#FFFFFF',
  ink: '#0B0B0B',
  /** Secondary text. */
  mute: '#5F5F5A',
  /** Placeholders, input borders, chip borders, chart labels. */
  faint: '#8C8C86',
  /** Card borders and dividers. */
  line: '#E5E5E0',
  /** Progress tracks, chart grid lines, chart fill. */
  track: '#EDEDE8',
  /** Quiet surfaces: notices, inactive avatars. */
  soft: '#F1F1EC',
  slate: '#6B6B66',
  /** Sleep bars, text on pale yellow. */
  dark: '#3A3A37',
  /** The one accent: score-up chips, streaks, badges, chart end dots, the "Leader" chip. */
  yellow: '#F4E04D',
  /** Your own row, tips. */
  paleYellow: '#FCF6CF',
  /** Camera and QR viewfinders. */
  viewfinder: '#1C1C1A',
  /** Error text only. */
  error: '#A3283A',
  /** Legacy accent from the first demo: now ink. */
  acc: '#0B0B0B',
  /** Legacy "current you" color. */
  now: '#8C8C86',
} as const;

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

/** Side padding of every screen. */
export const PAD = 20;

export const RADIUS = { button: 6, card: 12, chip: 22, pill: 999 } as const;

export const MAX_WIDTH = 720;

/** DM Sans, one family per weight (loaded in app/_layout.tsx). Never pair these with fontWeight. */
export const F = {
  regular: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  semibold: 'DMSans_600SemiBold',
  bold: 'DMSans_700Bold',
  extrabold: 'DMSans_800ExtraBold',
} as const;

export type Weight = keyof typeof F;

/** Text presets from the design. Every Text in the app should start from one of these. */
export const typo = {
  /** Home question: 28/34 semibold. */
  display: { fontFamily: F.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -0.5, color: C.ink },
  /** Sub-screen title: 24/28 semibold. */
  title: { fontFamily: F.semibold, fontSize: 24, lineHeight: 28, color: C.ink },
  /** Card heading: 17/22 semibold. */
  heading: { fontFamily: F.semibold, fontSize: 17, lineHeight: 22, color: C.ink },
  body: { fontFamily: F.regular, fontSize: 15, lineHeight: 20, color: C.ink },
  bodyMedium: { fontFamily: F.medium, fontSize: 15, lineHeight: 20, color: C.ink },
  bodySemibold: { fontFamily: F.semibold, fontSize: 15, lineHeight: 20, color: C.ink },
  small: { fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: C.mute },
  smallMedium: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: C.mute },
  /** Section heading above a card: 13 medium, mute. */
  section: { fontFamily: F.medium, fontSize: 13, lineHeight: 16, color: C.mute },
  /** Chart and tab labels. */
  tiny: { fontFamily: F.medium, fontSize: 11, lineHeight: 14, color: C.mute },
} satisfies Record<string, TextStyle>;

/** A big tabular number, e.g. num(40, 'extrabold') for the trend screens. */
export const num = (size: number, weight: Weight = 'bold'): TextStyle => ({
  fontFamily: F[weight],
  fontSize: size,
  lineHeight: Math.round(size * 1.15),
  letterSpacing: size >= 32 ? -1 : 0,
  color: C.ink,
  fontVariant: ['tabular-nums'],
});

export const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' });

/** The soft shadow of the floating tab bar (boxShadow works on iOS, Android and web in RN 0.76+). */
export const SHADOW = { boxShadow: '0 2px 10px rgba(0,0,0,0.06)' } as const;
