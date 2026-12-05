export const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));

export const clamp01 = (n: number): number => clamp(n, 0, 1);

/** value/target, capped at 1. A target of 0 or less is always met. */
export const ratio = (value: number, target: number): number => (target > 0 ? clamp01(value / target) : 1);

/** 1 up to `fullAt`, 0 from `zeroAt`, straight line in between. */
export function linearDown(value: number, fullAt: number, zeroAt: number): number {
  if (value <= fullAt) return 1;
  if (value >= zeroAt) return 0;
  return (zeroAt - value) / (zeroAt - fullAt);
}

/** Whole days from `from` to `to`, both YYYY-MM-DD. Negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
