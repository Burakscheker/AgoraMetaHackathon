import { lcg, normal } from './rng.ts';
import { avg, clamp } from './stats.ts';

/**
 * One night of data. Clock times are hours since the previous midnight, so 24.5 is 00:30.
 */
export interface Night {
  /** Last caffeine, clock hour. */
  c: number;
  /** Screens off, clock hour. */
  s: number;
  /** Lights out, clock hour. */
  b: number;
  /** Sleep, hours. */
  sl: number;
  /** Focus-ready hours the next day. */
  fo: number;
  /** Energy score, 0–100. */
  en: number;
}

/** A synthetic night also keeps the noise that generated it and its bedtime deviation. */
export interface PersonaNight extends Night {
  e1: number;
  e2: number;
  e3: number;
  dev: number;
}

export const ECE = { name: 'Ece', age: 26, role: 'product designer' } as const;

/** Ece's 30 synthetic nights, generated exactly as on the demo page. */
export function eceNights(seed = 20261205): PersonaNight[] {
  const r = lcg(seed);
  const N = () => normal(r);
  const D: PersonaNight[] = [];
  for (let i = 0; i < 30; i++)
    D.push({
      c: clamp(17.2 + N() * 1.4, 13, 20),
      s: clamp(24.4 + N() * 0.8, 22, 26.5),
      b: clamp(24.8 + N() * 0.8, 23, 27),
      e1: N(),
      e2: N(),
      e3: N(),
      dev: 0,
      sl: 0,
      fo: 0,
      en: 0,
    });
  Object.assign(D[29], { c: 19.3, s: 25.8, b: 26.3, e1: -0.4 });
  Object.assign(D[26], { c: 13.5, s: 22.6, b: 24.6, e1: 0.5 });
  Object.assign(D[22], { c: 19, s: 25.6, b: 26, e1: -0.6 });
  const mbRaw = avg(D.map((d) => d.b));
  D.forEach((d) => {
    d.dev = Math.abs(d.b - mbRaw);
    d.sl = clamp(7.6 - 0.16 * (d.c - 14) - 0.11 * (d.s - 22) - 0.25 * d.dev + d.e1 * 0.38, 4.3, 8.6);
    d.fo = clamp(1.1 + 0.6 * (d.sl - 5) + d.e2 * 0.35, 0.4, 5.5);
    d.en = clamp(34 + 9 * (d.sl - 5) - 7 * d.dev + d.e3 * 5, 10, 95);
  });
  return D;
}
