import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { streak, watchNights } from '@/data/nights';
import { useLive } from '@/data/useLive';
import { dur, hm } from '@/engine';
import { signOutUser, useAuth, useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { aiMode } from '@/services/ai';
import { BADGES } from '@/services/scoring';
import { Avatar, Card, Ghost, H2, H3, Mono, Notice, Pill, Row, Screen, Small } from '@/ui/components';
import { C, S } from '@/ui/theme';

export default function MeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { uid, profile, author } = useSignedIn();
  const nights = useLive(uid, watchNights(uid), []);
  const recent = [...nights.data].reverse().slice(0, 7);
  const earned = new Set(profile?.badges ?? []);

  return (
    <Screen>
      <Row gap={S.md}>
        <Avatar letter={author.avatar} size={56} tone="acc" />
        <View style={{ flex: 1 }}>
          <H2>{author.displayName}</H2>
          <Small>
            {profile?.points ?? 0} XP · {earned.size} of {BADGES.length} badges
          </Small>
        </View>
      </Row>

      <Card>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <Mono>Health score</Mono>
            <Text style={styles.score}>{profile?.healthScore !== undefined ? Math.round(profile.healthScore) : '–'}</Text>
            <Small>{profile?.healthScore !== undefined ? `out of 1000 · last update ${profile.scoreDate ?? ''}` : 'Take the two-minute survey to get your starting score.'}</Small>
          </View>
        </Row>
        {profile?.healthScore !== undefined ? (
          <Row style={{ flexWrap: 'wrap' }}>
            <Pill label="Daily check-in" onPress={() => router.push('/health/checkin')} />
            <Ghost small label="Redo survey" onPress={() => router.push('/health/setup')} />
          </Row>
        ) : (
          <Pill label="Get my health score" onPress={() => router.push('/health/setup')} />
        )}
        <Small>Built from your body, tobacco and lifestyle answers, then nudged every day by meals, sleep, activity, water, tobacco and alcohol.</Small>
      </Card>

      <Card>
        <H3>Badges</H3>
        {BADGES.map((b) => (
          <Row key={b.id} gap={S.md}>
            <View style={[styles.badge, earned.has(b.id) && { backgroundColor: C.acc, borderColor: C.acc }]}>
              {earned.has(b.id) && <Text style={{ color: C.bg, fontSize: 12 }}>✓</Text>}
            </View>
            <Small style={{ color: earned.has(b.id) ? C.ink : C.mute }}>{b.name}</Small>
          </Row>
        ))}
      </Card>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <H3>Nights</H3>
          <Ghost small label="Log a night" onPress={() => router.push('/night/new')} />
        </Row>
        {nights.error && <Notice tone="error">{friendlyError(nights.error)}</Notice>}
        {recent.length === 0 && !nights.loading && <Small>No nights logged yet. Log a few and Today starts using your own data.</Small>}
        {recent.map((n) => (
          <Row key={n.id} style={styles.night}>
            <Text style={styles.nightDate}>{n.date.slice(5)}</Text>
            <Text style={styles.nightSleep}>{dur(n.sleepHours)}</Text>
            <Small style={{ flex: 1, textAlign: 'right' }}>
              coffee {hm(n.lastCaffeine)} · screen {hm(n.screenOff)}
            </Small>
          </Row>
        ))}
        {nights.data.length > 0 && <Small>{streak(nights.data.map((n) => n.date))}-night logging streak</Small>}
      </Card>

      <Card>
        <H3>Leaderboard</H3>
        <Small>Everyone’s health score, highest first.</Small>
        <Ghost label="Open leaderboard" onPress={() => router.push('/leaderboard')} />
      </Card>

      <Card>
        <Mono>This build</Mono>
        <Small>Data: Firebase Authentication and Firestore.</Small>
        <Small>AI: {aiMode === 'mock' ? 'offline mock. Set EXPO_PUBLIC_AI_URL to connect the AI service.' : 'connected to the AI service.'}</Small>
        <Small>Health score: server/lib/scoring. XP and badges: services/scoring.ts.</Small>
      </Card>

      {user?.isAnonymous && <Small>This is a demo account: once you sign out, it cannot be opened again.</Small>}
      <Ghost label="Sign out" onPress={() => void signOutUser()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  score: { fontSize: 48, lineHeight: 54, letterSpacing: -1.5, color: C.acc, fontVariant: ['tabular-nums'] },
  badge: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  night: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.sm, gap: S.md },
  nightDate: { width: 48, fontSize: 14, color: C.mute, fontVariant: ['tabular-nums'] },
  nightSleep: { fontSize: 15, color: C.ink },
});
