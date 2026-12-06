/**
 * Demo-only content, kept in one place. Anything shown from this file is marked "Sample" on screen.
 * - DEMO_FRIENDS fill the Friends tab of the demo account (persona "ece") only.
 * - restingHeartRate() stands in until a phone or watch health connection exists.
 */

export interface DemoFriend {
  /** Starts with "demo-" so screens can tell it from a real uid. */
  id: string;
  displayName: string;
  avatar: string;
  healthScore: number;
  scoreDelta: number;
  streak: number;
  /** Real badge ids from services/scoring.ts. */
  badges: string[];
}

export const isDemoId = (id: string) => id.startsWith('demo-');

export const DEMO_FRIENDS: readonly DemoFriend[] = [
  { id: 'demo-deniz', displayName: 'Deniz', avatar: 'D', healthScore: 768, scoreDelta: -2, streak: 4, badges: ['first_score'] },
  { id: 'demo-mert', displayName: 'Mert', avatar: 'M', healthScore: 731, scoreDelta: 1, streak: 9, badges: ['first_score', 'first_checkin', 'logging_streak_7'] },
  { id: 'demo-defne', displayName: 'Defne', avatar: 'D', healthScore: 689, scoreDelta: -5, streak: 2, badges: ['first_score', 'first_checkin', 'first_meal'] },
  { id: 'demo-arda', displayName: 'Arda', avatar: 'A', healthScore: 655, scoreDelta: 2, streak: 6, badges: ['first_score'] },
  { id: 'demo-zeynep', displayName: 'Zeynep', avatar: 'Z', healthScore: 640, scoreDelta: -1, streak: 1, badges: ['first_score'] },
  { id: 'demo-emre', displayName: 'Emre', avatar: 'E', healthScore: 598, scoreDelta: 6, streak: 3, badges: ['first_score', 'first_workout'] },
];

export const demoFriend = (id: string) => DEMO_FRIENDS.find((f) => f.id === id);

/** Small deterministic generator, so the sample series looks the same every time. */
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Sample resting heart rate for the last `days` days, oldest first: drifts from about 65 to 62 bpm. */
export function restingHeartRate(days: number, today = new Date()): { date: string; bpm: number }[] {
  const r = rng(4242);
  const out: { date: string; bpm: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const p = (n: number) => String(n).padStart(2, '0');
    const t = 1 - i / Math.max(1, days - 1);
    out.push({ date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, bpm: Math.round(65 - 3 * t + (r() - 0.5) * 3) });
  }
  return out;
}
