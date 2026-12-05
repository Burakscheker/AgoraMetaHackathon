/** Clock hour to "HH:MM". Hours past midnight wrap: 24.5 → "00:30". */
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

/** Hours to "7 sa 30 dk". */
export function dur(h: number): string {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)} sa ${String(m % 60).padStart(2, '0')} dk`;
}

const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

/** yyyy-mm-dd → "5 Ara". */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}
