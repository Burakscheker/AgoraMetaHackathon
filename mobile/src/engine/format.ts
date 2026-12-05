/** Clock hour to "HH:MM". Hours past midnight wrap: 24.55 → "00:33". */
export function hm(h: number): string {
  h = ((h % 24) + 24) % 24;
  let H = Math.floor(h),
    M = Math.round((h - H) * 60);
  if (M === 60) {
    H = (H + 1) % 24;
    M = 0;
  }
  return String(H).padStart(2, '0') + ':' + String(M).padStart(2, '0');
}

/** Hours to "6 h 30 min". */
export function dur(h: number): string {
  const m = Math.round(h * 60);
  return Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min';
}

/** Absolute duration, lab style: −1.5 → "1 h 30 min". */
export function hmin(h: number): string {
  const m = Math.round(Math.abs(h) * 60);
  return Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min';
}

/** Signed minutes: 30 → "+30 min", −12.4 → "−12 min". */
export const smin = (m: number): string => (m >= 0 ? '+' : '−') + Math.abs(Math.round(m)) + ' min';

export const fx = (x: number, d = 1): string => x.toFixed(d);

/** Signed number with a real minus sign. */
export const sg = (x: number): string => (x >= 0 ? '+' : '−') + Math.abs(x);
