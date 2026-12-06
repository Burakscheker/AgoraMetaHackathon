import { useSignedIn } from '@/lib/auth';
import { daysAgo } from '@/lib/dates';
import { BADGES } from '@/services/scoring';

import { DEMO_FRIENDS } from './demo';
import { watchFriendIds, watchProfiles } from './friends';
import { useLive } from './useLive';

export interface RankRow {
  /** uid, or a "demo-" id for the demo account's sample friends. */
  id: string;
  name: string;
  avatar: string;
  score: number;
  /** Change at the last close, only when that close was today or yesterday ("since yesterday"). */
  delta: number | null;
  streak: number;
  badges: string[];
  me: boolean;
  demo: boolean;
  rank: number;
}

/** A change counts as "since yesterday" only when the last close was today or yesterday. */
export function freshDelta(p: { scoreDate?: string; scoreDelta?: number }): number | null {
  return p.scoreDate && p.scoreDate >= daysAgo(1) && typeof p.scoreDelta === 'number' ? p.scoreDelta : null;
}

/** Badge ids the app still awards; older ids (first_post from the feed) would inflate the counts. */
const known = (badges: readonly string[] | undefined) => (badges ?? []).filter((id) => BADGES.some((b) => b.id === id));

/**
 * You and your friends by health score (Friends tab, You tiles). The demo account also gets the
 * sample friends from data/demo.ts (rows marked demo). Friends without a score yet are left out.
 */
export function useFriendsRanking() {
  const { uid, profile, author } = useSignedIn();
  const ids = useLive(uid, watchFriendIds(uid), [] as string[]);
  const sorted = [...ids.data].sort();
  const key = sorted.length ? `${uid}|${sorted.join(',')}` : null;
  const friends = useLive(key, watchProfiles(sorted), []);

  const rows: Omit<RankRow, 'rank'>[] = [];
  if (profile?.healthScore !== undefined) {
    rows.push({
      id: uid,
      name: author.displayName,
      avatar: author.avatar,
      score: Math.round(profile.healthScore),
      delta: freshDelta(profile),
      streak: profile.streak ?? 0,
      badges: known(profile.badges),
      me: true,
      demo: false,
    });
  }
  for (const p of friends.data) {
    if (p.id === uid || p.healthScore === undefined) continue;
    rows.push({
      id: p.id,
      name: p.displayName,
      avatar: p.avatar,
      score: Math.round(p.healthScore),
      delta: freshDelta(p),
      streak: p.streak ?? 0,
      badges: known(p.badges),
      me: false,
      demo: false,
    });
  }
  if (profile?.persona === 'ece') {
    for (const f of DEMO_FRIENDS) {
      rows.push({ id: f.id, name: f.displayName, avatar: f.avatar, score: f.healthScore, delta: f.scoreDelta, streak: f.streak, badges: f.badges, me: false, demo: true });
    }
  }
  const ranked: RankRow[] = rows.sort((a, b) => b.score - a.score).map((r, i) => ({ ...r, rank: i + 1 }));
  return {
    rows: ranked,
    myRank: ranked.find((r) => r.me)?.rank ?? null,
    friendIds: ids.data,
    loading: ids.loading || friends.loading,
    error: ids.error ?? friends.error,
  };
}
