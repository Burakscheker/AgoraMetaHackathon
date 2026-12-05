/**
 * Seeded randomness. The same seed gives the same numbers as the demo page,
 * which is what the golden test in `test/engine.test.mjs` checks.
 */
export type Rng = () => number;

/** Park–Miller "minimal standard" generator: s ← s·16807 mod (2³¹ − 1). */
export function lcg(seed: number): Rng {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Box–Muller standard normal draw, as on the overview page. */
export function normal(r: Rng): number {
  const u = r() || 1e-9,
    v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** The lab page's Box–Muller uses 6.2832 for 2π; kept as is so its numbers match the demo. */
export function labGauss(r: Rng): number {
  const u = r() || 1e-9,
    v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * v);
}
