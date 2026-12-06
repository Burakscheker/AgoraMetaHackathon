import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Share, StyleSheet, Text, View } from 'react-native';

import { useLive } from '@/data/useLive';
import { useHealthSetup } from '@/features/workout/hooks';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { n0, signed } from '@/lib/format';
import { watchDays } from '@/services/health';
import { HORIZONS, LEVERS, MIN_DAYS, projectScore } from '@/services/projection';
import type { Horizon, Lever, Projection } from '@/services/projection';
import { FanChart } from '@/ui/charts';
import { BackLink, Button, Card, Chip, EmptyState, H2, Notice, Screen, Segmented, Small, useFlash } from '@/ui/components';
import { C, num, S, typo } from '@/ui/theme';

/**
 * "Böyle devam edersen": two futures of the health score side by side, as ranges. Current you repeats
 * the last closed days; changed you makes one change on those same days. A Future me card shares it.
 */
export default function FutureScreen() {
  const { uid, profile } = useSignedIn();
  const health = useHealthSetup(uid);
  const days = useLive(uid, watchDays(uid), []);
  const [lever, setLever] = useState<Lever>('sleep');
  const [horizon, setHorizon] = useState<Horizon>(90);
  /** The last answer and the request it answered; the previous chart stays up while a new one loads. */
  const [answer, setAnswer] = useState<{ key: string; result: Projection | null; error: string | null } | null>(null);
  const [result, setResult] = useState<Projection | null>(null);
  const [flashNode, flash] = useFlash();

  const score = profile?.healthScore;
  const setup = health.setup;
  const closed = days.data;
  const ready = score !== undefined && setup !== null && !days.loading && closed.length >= MIN_DAYS;
  const lastDate = closed[closed.length - 1]?.date ?? '';
  const smokes = (setup?.tobaccoBaselinePerDay ?? 0) > 0;
  const levers = LEVERS.filter((l) => l.id !== 'smoke_less' || smokes);
  const chosen = LEVERS.find((l) => l.id === lever) ?? LEVERS[0];
  const span = HORIZONS.find((h) => h.value === horizon)?.span ?? '';

  // What is asked: `closed` changes identity on every snapshot, the last closed day says when it really changed.
  const key = ready ? `${score}|${lastDate}|${closed.length}|${lever}|${horizon}` : null;
  const busy = key !== null && answer?.key !== key;
  const error = answer?.key === key ? answer.error : null;

  useEffect(() => {
    if (!key || score === undefined || !setup) return;
    // An answer to an older lever or horizon is dropped when it arrives late.
    let live = true;
    projectScore({ currentScore: score, body: setup.body, tobaccoBaselinePerDay: setup.tobaccoBaselinePerDay, days: closed.map((d) => d.input), lever, horizon }).then(
      (r) => {
        if (!live) return;
        setResult(r);
        setAnswer({ key, result: r, error: null });
      },
      (e) => {
        if (live) setAnswer({ key, result: null, error: friendlyError(e) });
      },
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const loading = health.loading || days.loading;
  if (!loading && !ready) {
    return (
      <Screen edges={['top', 'bottom']} contentStyle={styles.content}>
        <BackLink label="Geri" />
        <EmptyState
          title="Tahmin için birkaç gün gerekiyor"
          body={
            score === undefined || !setup
              ? 'Önce başlangıç sorularını cevapla; skorun oradan başlıyor.'
              : `En az ${MIN_DAYS} günü kapatınca, böyle devam edersen skorunun nereye gideceğini gösteririm. Şu an ${closed.length} gün var.`
          }
        />
      </Screen>
    );
  }

  const end = result ? { now: result.now[result.now.length - 1], changed: result.changed[result.changed.length - 1] } : null;
  const gain = end ? end.changed[2] - end.now[2] : 0;
  // One scale for both charts, so the bands can be compared by eye.
  const all = result ? [...result.now, ...result.changed].flat() : [];
  const lo = all.length ? Math.floor((Math.min(...all) - 5) / 10) * 10 : 0;
  const hi = all.length ? Math.ceil((Math.max(...all) + 5) / 10) * 10 : 1000;

  const share = async () => {
    if (!end) return;
    const text = `Future me · ${span} sağlık skorum yaklaşık ${n0(end.changed[2])} / 1000 olabilir: ${chosen.share} ile (bugün ${n0(score ?? 0)}). Bir tahmin aralığı, sağlık sözü değil. #Agora`;
    try {
      if (Platform.OS === 'web') throw new Error('no share sheet');
      await Share.share({ message: text });
    } catch {
      await Clipboard.setStringAsync(text).catch(() => undefined);
      flash('Paylaşım metni kopyalandı');
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen edges={['top', 'bottom']} contentStyle={styles.content}>
        <BackLink label="Geri" />
        <View style={{ gap: S.xs }}>
          <H2>Böyle devam edersen</H2>
          <Small>Son {closed.length} kapanmış gününe göre skorunun gidebileceği aralık. Bir tahmin, sağlık sözü değil.</Small>
        </View>

        <Segmented options={HORIZONS.map((h) => ({ value: h.value, label: h.label }))} value={horizon} onChange={setHorizon} />
        <View style={styles.chips}>
          {levers.map((l) => (
            <Chip key={l.id} label={l.chip} active={l.id === lever} onPress={() => setLever(l.id)} accessibilityLabel={`Değişiklik: ${l.change}`} />
          ))}
        </View>

        {error ? <Notice tone="error">{error}</Notice> : null}

        {!result ? (
          <Card style={styles.loading}>
            <ActivityIndicator color={C.ink} accessibilityLabel="Tahmin hesaplanıyor" />
          </Card>
        ) : (
          <>
            <Card style={[styles.twin, busy && { opacity: 0.5 }]}>
              <Text style={typo.bodySemibold}>Şimdiki sen</Text>
              <Small>Son günlerin aynen tekrar ederse</Small>
              <FanChart days={result.days} q={result.now} color={C.now} lo={lo} hi={hi} baseline={score ?? 0} />
            </Card>
            <Card style={[styles.twin, busy && { opacity: 0.5 }]}>
              <Text style={typo.bodySemibold}>Değişen sen</Text>
              <Small>{chosen.change}</Small>
              <FanChart days={result.days} q={result.changed} color={C.ink} lo={lo} hi={hi} baseline={score ?? 0} />
            </Card>
            <Small>Koyu bant: olasılıkların ortadaki %50’si. Açık bant: %80’i. Kesik çizgi bugünkü skorun.</Small>

            {end ? (
              <Notice>
                {`${span} skorun büyük ihtimalle ${n0(end.now[0])}–${n0(end.now[4])} arasında (ortanca ${n0(end.now[2])}). `}
                {gain >= 1
                  ? `${chosen.change}: ${n0(end.changed[0])}–${n0(end.changed[4])} (ortanca ${n0(end.changed[2])}), ${signed(gain)} puan.`
                  : 'Bu değişikliği son günlerinde zaten yapıyorsun; skoruna fark etmiyor. Başka birini dene.'}
              </Notice>
            ) : null}

            {end && gain >= 1 ? (
              <Card style={styles.story}>
                <Text style={styles.storyLabel}>Future me · {span}</Text>
                <Text style={num(56, 'extrabold')}>{n0(end.changed[2])}</Text>
                <Text style={typo.small}>
                  {chosen.share} ile · bugün {n0(score ?? 0)} · {signed(gain)} puan
                </Text>
                <Button label="Paylaş" variant="outline" size="md" onPress={share} />
              </Card>
            ) : null}
          </>
        )}
      </Screen>
      {flashNode}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: S.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: S.sm },
  loading: { minHeight: 120, alignItems: 'center', justifyContent: 'center' },
  twin: { gap: S.xs },
  story: { gap: S.sm, alignItems: 'flex-start', backgroundColor: C.paleYellow, borderColor: C.yellow },
  storyLabel: { ...typo.smallMedium, color: C.mute },
});
