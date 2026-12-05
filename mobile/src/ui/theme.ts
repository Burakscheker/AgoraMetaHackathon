import { Platform } from 'react-native';

/** Colors from the demo page (demo/index.html :root). */
export const C = {
  bg: '#ffffff',
  soft: '#f5f5f3',
  ink: '#141414',
  /** #141414a0 */
  mute: 'rgba(20,20,20,0.63)',
  /** #14141433 */
  faint: 'rgba(20,20,20,0.2)',
  /** #1414141f */
  line: 'rgba(20,20,20,0.12)',
  /** Changed you, highlights, step numbers. */
  acc: '#a3283a',
  /** Current you. */
  now: '#b4aea4',
} as const;

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const MAX_WIDTH = 720;

export const MONO = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' });
