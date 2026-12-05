import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { streak, watchNights } from '@/data/nights';
import { useLive } from '@/data/useLive';
import { signOutUser, useAuth, useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { dur, hm, shortDate } from '@/lib/format';
import { aiMode } from '@/services/ai';
import { BADGES } from '@/services/scoring';
import { Avatar, Card, Ghost, H2, H3, Mono, Notice, Row, Screen, Small } from '@/ui/components';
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
            {profile?.healthScore !== undefined ? `Skor ${Math.round(profile.healthScore)} · ` : ''}
            {profile?.points ?? 0} XP · {earned.size}/{BADGES.length} rozet
          </Small>
        </View>
      </Row>

      <Card>
        <H3>Sağlık skoru</H3>
        <Row style={{ flexWrap: 'wrap' }}>
          <Ghost small label={profile?.healthScore !== undefined ? 'Anketi yeniden yap' : 'Ankete başla'} onPress={() => router.push('/health/setup')} />
          <Ghost small label="Sıralama" onPress={() => router.push('/leaderboard')} />
        </Row>
        <Small>Anket cevapların sadece sana görünür; sıralamada yalnızca skorun yer alır.</Small>
      </Card>

      <Card>
        <H3>Rozetler</H3>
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
          <H3>Geceler</H3>
          <Ghost small label="Gece kaydet" onPress={() => router.push('/night/new')} />
        </Row>
        {nights.error && <Notice tone="error">{friendlyError(nights.error)}</Notice>}
        {recent.length === 0 && !nights.loading && <Small>Henüz gece kaydı yok. Uyku, günlük skorunun bir parçası.</Small>}
        {recent.map((n) => (
          <Row key={n.id} style={styles.night}>
            <Text style={styles.nightDate}>{shortDate(n.date)}</Text>
            <Text style={styles.nightSleep}>{dur(n.sleepHours)}</Text>
            <Small style={{ flex: 1, textAlign: 'right' }}>yatış {hm(n.bedtime)}</Small>
          </Row>
        ))}
        {nights.data.length > 0 && <Small>{streak(nights.data.map((n) => n.date))} gecelik kayıt serisi</Small>}
      </Card>

      <Card>
        <Mono>Bu sürüm</Mono>
        <Small>Veri: Firebase Authentication ve Firestore.</Small>
        <Small>Sunucu: {aiMode === 'mock' ? 'bağlı değil (EXPO_PUBLIC_AI_URL ayarlanmamış).' : 'bağlı; skor ve öğün tahmini sunucuda hesaplanıyor.'}</Small>
      </Card>

      {user?.isAnonymous && <Small>Bu bir demo hesabı: çıkış yaparsan bir daha açılamaz.</Small>}
      <Ghost label="Çıkış yap" onPress={() => void signOutUser()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  badge: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  night: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.sm, gap: S.md },
  nightDate: { width: 56, fontSize: 14, color: C.mute, fontVariant: ['tabular-nums'] },
  nightSleep: { fontSize: 15, color: C.ink },
});
