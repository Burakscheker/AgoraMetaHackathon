import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DayItems } from '@/components/DayItems';
import { watchTodayMeals } from '@/data/meals';
import { isoDate, watchNights } from '@/data/nights';
import type { HealthSetupDoc } from '@/data/types';
import { useLive } from '@/data/useLive';
import { useSignedIn } from '@/lib/auth';
import { dur, hm, shortDate } from '@/lib/format';
import { getHealthSetup, todayId, watchDays } from '@/services/health';
import { LineChart } from '@/ui/charts';
import { Card, Ghost, H3, Mono, Pill, Row, Screen, Small } from '@/ui/components';
import { C, S } from '@/ui/theme';

/** A word for the score band, so the number reads at a glance. */
function band(score: number): string {
  if (score >= 800) return 'Çok iyi';
  if (score >= 650) return 'İyi';
  if (score >= 500) return 'Orta';
  if (score >= 350) return 'Gelişmeli';
  return 'Düşük';
}

/** Home: the health score, its trend, and what is left to do today. */
export default function ScoreScreen() {
  const router = useRouter();
  const { uid, profile, author } = useSignedIn();
  const days = useLive(uid, watchDays(uid), []);
  const meals = useLive(uid, watchTodayMeals(uid), []);
  const nights = useLive(uid, watchNights(uid), []);
  const [setup, setSetup] = useState<HealthSetupDoc | null>(null);

  const score = profile?.healthScore;
  useEffect(() => {
    if (score !== undefined) getHealthSetup(uid).then(setSetup, () => undefined);
  }, [uid, score]);

  if (score === undefined) {
    return (
      <Screen>
        <Mono>Sağlık skoru</Mono>
        <Text style={styles.hello}>Merhaba {author.displayName.split(' ')[0]}</Text>
        <Card>
          <H3>Skorunu öğren</H3>
          <Small>İki dakikalık anket: vücut, sigara ve yaşam tarzı. Sonra her gün öğünlerin, uykun, adımların, suyun, sigara ve alkolle skorun yavaş yavaş değişir.</Small>
          <Pill label="Ankete başla" onPress={() => router.push('/health/setup')} />
        </Card>
        <Small>Alışkanlık skoru, tanı değildir. Tıbbi tavsiye değildir.</Small>
      </Screen>
    );
  }

  const history = days.data;
  const today = todayId();
  const closedToday = history.find((d) => d.date === today);
  const lastDay = history[history.length - 1];
  const weekAgo = history.length >= 8 ? history[history.length - 8].scoreAfter : history[0]?.scoreBefore;
  const delta = weekAgo !== undefined ? score - weekAgo : undefined;

  const points: [number, number][] = history.map((d, i) => [i, d.scoreAfter]);
  if (history.length && !closedToday) points.push([history.length, score]);
  const lo = Math.min(...points.map((p) => p[1]), score),
    hi = Math.max(...points.map((p) => p[1]), score);
  const pad = Math.max(10, (hi - lo) * 0.25);
  const yLo = Math.floor((lo - pad) / 10) * 10,
    yHi = Math.ceil((hi + pad) / 10) * 10;

  const kcal = meals.data.reduce((s, m) => s + m.totalKcal, 0);
  const kcalTarget = setup?.targets.kcal;
  const yesterday = (() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return isoDate(d);
  })();
  const lastNight = nights.data.find((n) => n.date === yesterday);

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <Mono>Sağlık skoru</Mono>
        <Text style={styles.hello}>Merhaba {author.displayName.split(' ')[0]}</Text>
      </View>

      <Card style={styles.scoreCard}>
        <Row style={{ alignItems: 'flex-end', gap: S.sm }}>
          <Text style={styles.score}>{Math.round(score)}</Text>
          <Text style={styles.outOf}>/ 1000</Text>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={styles.band}>{band(score)}</Text>
          {delta !== undefined && (
            <Text style={[styles.delta, { color: delta >= 0 ? C.acc : C.mute }]}>
              {delta >= 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(1)} son 7 gün
            </Text>
          )}
        </Row>
        {points.length >= 2 && (
          <LineChart
            series={[{ points, color: C.acc, width: 2.4, dot: true }]}
            x={[0, points.length - 1]}
            y={[yLo, yHi]}
            xTicks={[
              [0, shortDate(history[0].date)],
              [points.length - 1, 'bugün'],
            ]}
            yTicks={[
              [yLo, String(yLo)],
              [yHi, String(yHi)],
            ]}
            height={140}
            left={38}
          />
        )}
        <Small>Skor her gün o günün puanına doğru küçük bir adım atar; tek bir iyi ya da kötü gün onu çok oynatmaz.</Small>
      </Card>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <H3>Bugün</H3>
          {closedToday && <Mono>Kapandı · {Math.round(closedToday.dayScore)} puan</Mono>}
        </Row>
        {closedToday ? (
          <DayItems items={closedToday.items} />
        ) : (
          <>
            <Row style={styles.todayRow}>
              <Small style={styles.todayLabel}>Öğünler</Small>
              <Small style={styles.todayValue}>
                {meals.data.length ? `${meals.data.length} öğün · ${kcal} kcal${kcalTarget ? ` / ${kcalTarget}` : ''}` : 'henüz yok'}
              </Small>
            </Row>
            <Row style={styles.todayRow}>
              <Small style={styles.todayLabel}>Dün gece</Small>
              <Small style={styles.todayValue}>{lastNight ? `${dur(lastNight.sleepHours)}, yatış ${hm(lastNight.bedtime)}` : 'kayıt yok'}</Small>
            </Row>
            <Pill label="Günü kapat" onPress={() => router.push('/health/checkin')} />
            <Row style={{ flexWrap: 'wrap' }}>
              <Ghost small label="Öğün fotoğrafı" onPress={() => router.push('/snap')} />
              <Ghost small label="Gece kaydet" onPress={() => router.push('/night/new')} />
            </Row>
          </>
        )}
      </Card>

      {lastDay && lastDay.date !== today && (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <H3>Son gün</H3>
            <Small>
              {shortDate(lastDay.date)} · {Math.round(lastDay.dayScore)} puan
            </Small>
          </Row>
          <DayItems items={lastDay.items} />
          <Small>Girilmeyen kalemler mevcut seviyenden sayılır: atlamak ne puan kazandırır ne kaybettirir.</Small>
        </Card>
      )}

      <Small>Alışkanlık skoru, tanı değildir. Tıbbi tavsiye değildir.</Small>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hello: { fontSize: 26, color: C.ink, letterSpacing: -0.6 },
  scoreCard: { gap: S.sm },
  score: { fontSize: 96, lineHeight: 100, letterSpacing: -4, color: C.acc, fontVariant: ['tabular-nums'] },
  outOf: { fontSize: 20, color: C.mute, marginBottom: 14 },
  band: { fontSize: 20, color: C.ink },
  delta: { fontSize: 14, fontVariant: ['tabular-nums'] },
  todayRow: { justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.sm },
  todayLabel: { color: C.ink },
  todayValue: { textAlign: 'right', flexShrink: 1 },
});
