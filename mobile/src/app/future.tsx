import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Share, StyleSheet, Text, View } from 'react-native';

import { useLive } from '@/data/useLive';
import { useHealthSetup } from '@/features/workout/hooks';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { n0, signed } from '@/lib/format';
import { watchDays } from '@/services/health';
import { HORIZONS, LEVERS, MIN_DAYS, projectScore, resultTiles } from '@/services/projection';
import type { Horizon, Lever, Projection } from '@/services/projection';
import { FanChart } from '@/ui/charts';
import { BackLink, Button, Card, Chip, EmptyState, H2, Notice, Screen, Segmented, Small, useFlash } from '@/ui/components';
import { C, num, S, typo } from '@/ui/theme';

/**
 * "If you keep this up": two futures of the health score side by side, as ranges. Current you repeats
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
        <BackLink label="Back" />
        <EmptyState
          title="A projection needs a few days"
          body={
            score === undefined || !setup
              ? 'Answer the starting questions first; your score starts from there.'
              : `Once you close at least ${MIN_DAYS} days, I can show where your score is headed if you keep this up. You have ${closed.length} so far.`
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
    const text = `Future me · ${span} my health score could be about ${n0(end.changed[2])} / 1000 with ${chosen.share} (today ${n0(score ?? 0)}). A projected range, not a health promise. #Agora`;
    try {
      if (Platform.OS === 'web') throw new Error('no share sheet');
      await Share.share({ message: text });
    } catch {
      await Clipboard.setStringAsync(text).catch(() => undefined);
      flash('Share text copied');
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen edges={['top', 'bottom']} contentStyle={styles.content}>
        <BackLink label="Back" />
        <View style={{ gap: S.xs }}>
          <H2>If you keep this up</H2>
          <Small>The range your score could reach, based on your last {closed.length} closed days. A projection, not a health promise.</Small>
        </View>

        <Segmented options={HORIZONS.map((h) => ({ value: h.value, label: h.label }))} value={horizon} onChange={setHorizon} />
        <View style={styles.chips}>
          {levers.map((l) => (
            <Chip key={l.id} label={l.chip} active={l.id === lever} onPress={() => setLever(l.id)} accessibilityLabel={`Change: ${l.change}`} />
          ))}
        </View>

        {error ? <Notice tone="error">{error}</Notice> : null}

        {!result ? (
          <Card style={styles.loading}>
            <ActivityIndicator color={C.ink} accessibilityLabel="Calculating the projection" />
          </Card>
        ) : (
          <>
            <Card style={[styles.twin, busy && { opacity: 0.5 }]}>
              <Text style={typo.bodySemibold}>You now</Text>
              <Small>If your recent days repeat as they are</Small>
              <FanChart days={result.days} q={result.now} color={C.now} lo={lo} hi={hi} baseline={score ?? 0} />
            </Card>
            <Card style={[styles.twin, busy && { opacity: 0.5 }]}>
              <Text style={typo.bodySemibold}>You, changed</Text>
              <Small>{chosen.change}</Small>
              <FanChart days={result.days} q={result.changed} color={C.ink} lo={lo} hi={hi} baseline={score ?? 0} />
            </Card>
            <Small>Dark band: the middle 50% of outcomes. Light band: 80%. The dashed line is your score today.</Small>

            {end && gain >= 1 ? (
              <View style={[styles.tiles, busy && { opacity: 0.5 }]}>
                {resultTiles(result, lever, horizon).map((t) => (
                  <View key={t.label} style={styles.tile}>
                    <Text style={num(26, 'semibold')}>{t.value}</Text>
                    <Text style={typo.small}>{t.label}</Text>
                  </View>
                ))}
              </View>
            ) : end ? (
              <Notice>You already do this on your recent days, so it makes no difference to your score. Try another one.</Notice>
            ) : null}

            {end && gain >= 1 ? (
              <Card style={styles.story}>
                <Text style={styles.storyLabel}>Future me · {span}</Text>
                <Text style={num(56, 'extrabold')}>{n0(end.changed[2])}</Text>
                <Text style={typo.small}>
                  with {chosen.share} · today {n0(score ?? 0)} · {signed(gain)} points
                </Text>
                <Button label="Share" variant="outline" size="md" onPress={share} />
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
  tiles: { flexDirection: 'row', flexWrap: 'wrap', columnGap: S.lg },
  tile: { flexGrow: 1, flexBasis: '40%', gap: 2, paddingVertical: S.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.line },
  story: { gap: S.sm, alignItems: 'flex-start', backgroundColor: C.paleYellow, borderColor: C.yellow },
  storyLabel: { ...typo.smallMedium, color: C.mute },
});
