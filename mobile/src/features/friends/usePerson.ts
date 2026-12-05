import { demoFriend, isDemoId } from '@/data/demo';
import { watchProfiles } from '@/data/friends';
import type { UserProfile } from '@/data/types';
import { useLive } from '@/data/useLive';
import { freshDelta } from '@/data/useRanking';
import { daysAgo } from '@/lib/dates';
import { BADGES } from '@/services/scoring';

/** What a friend's page shows: only the public part of a profile. */
export interface Person {
  id: string;
  name: string;
  avatar: string;
  score: number | null;
  /** Change since yesterday, or null when the last close is older. */
  delta: number | null;
  streak: number;
  /** Names of the earned badges, in the order of BADGES. */
  badges: string[];
  /** A sample friend of the demo account (data/demo.ts). */
  demo: boolean;
}

/** Firebase uids are letters, digits, "-" and "_"; anything else (a broken link) cannot be queried. */
const looksLikeUid = (id: string) => /^[\w-]{1,128}$/.test(id);

/** Badge ids to names, in the order of BADGES; ids from older app versions are left out. */
export const badgeNames = (ids: readonly string[]) => BADGES.filter((b) => ids.includes(b.id)).map((b) => b.name);

/** The streak counts only while it is alive: the last close was today or yesterday. */
const freshStreak = (p: UserProfile) => (p.scoreDate && p.scoreDate >= daysAgo(1) ? (p.streak ?? 0) : 0);

/** A person's public profile: a sample friend for "demo-" ids, users/{id} live otherwise. */
export function usePerson(id: string): { person: Person | null; loading: boolean; error: Error | null } {
  const real = !isDemoId(id) && looksLikeUid(id);
  const live = useLive(real ? id : null, watchProfiles([id]), []);

  if (isDemoId(id)) {
    const f = demoFriend(id);
    const person = f
      ? { id, name: f.displayName, avatar: f.avatar, score: f.healthScore, delta: f.scoreDelta, streak: f.streak, badges: badgeNames(f.badges), demo: true }
      : null;
    return { person, loading: false, error: null };
  }
  const p = live.data.find((d) => d.id === id);
  const person = p
    ? {
        id,
        name: p.displayName,
        avatar: p.avatar,
        score: p.healthScore === undefined ? null : Math.round(p.healthScore),
        delta: freshDelta(p),
        streak: freshStreak(p),
        badges: badgeNames(p.badges ?? []),
        demo: false,
      }
    : null;
  return { person, loading: live.loading, error: live.error };
}
