import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { setDayLogFields, watchDayLog } from '@/data/daylog';
import type { HealthSetupDoc, LogEntry } from '@/data/types';
import { useLive } from '@/data/useLive';
import { BEDTIME, draftOf, entryOf, MAX_COUNT, MAX_STEPS, MAX_WATER_ML, parseSteps, sleepHours, WAKE, WATER_STEP_ML } from '@/features/log/values';
import type { LogDraft } from '@/features/log/values';
import { FormGroup } from '@/features/workout/FormGroup';
import { useHealthSetup, useTodayClosed } from '@/features/workout/hooks';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { dur, hm, n0, water } from '@/lib/format';
import { useToday } from '@/lib/useToday';
import { BackLink, Button, Card, Field, H2, LabeledSlider, Notice, Screen, Small, Stepper } from '@/ui/components';
import { C, PAD, S, typo } from '@/ui/theme';

/**
 * Daily log: last night's sleep, water, steps, tobacco and alcohol, entered by hand rather than
 * read from a chat note. Saved to today's log, which closing the day sends to the score engine.
 */
export default function DailyLogScreen() {
  const { uid } = useSignedIn();
  const today = useToday();
  const log = useLive(`${uid}|${today}`, watchDayLog(uid, today), {} as LogEntry);
  const health = useHealthSetup(uid);

  if (log.loading) {
    return (
      <Screen edges={['top', 'bottom']} contentStyle={styles.content}>
        <BackLink label="Back" />
        <ActivityIndicator color={C.ink} accessibilityLabel="Loading today’s log" />
      </Screen>
    );
  }
  // Starts from what is already in today's log; a new day is a new form.
  return <LogForm key={today} uid={uid} today={today} before={log.data} setup={health.setup} loadError={log.error ? friendlyError(log.error) : null} />;
}

function LogForm({
  uid,
  today,
  before,
  setup,
  loadError,
}: {
  uid: string;
  today: string;
  before: LogEntry;
  setup: HealthSetupDoc | null;
  loadError: string | null;
}) {
  const router = useRouter();
  const todayClosed = useTodayClosed(uid);
  const [draft, setDraft] = useState<LogDraft>(() => draftOf(before));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = (patch: Partial<LogDraft>) => setDraft((d) => ({ ...d, ...patch }));
  // Tobacco is asked of those who use it, or who already logged it today.
  const smokes = setup?.tobacco.cigarettes.kind === 'current' || before.cigarettes !== undefined;
  const hookah = (setup?.tobacco.hookahPerWeek ?? 0) > 0 || before.hookahSessions !== undefined;
  const stepsBad = draft.steps !== '' && parseSteps(draft.steps) === null;
  const hours = draft.sleep ? sleepHours(draft.sleep.bedtime, draft.sleep.wake) : null;
  const oddSleep = hours === null ? null : sleepOdd(hours);

  const save = async () => {
    if (stepsBad || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { set, clear } = entryOf(draft, before);
      await setDayLogFields(uid, set, clear, today);
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <Screen
      edges={['top', 'bottom']}
      contentStyle={styles.content}
      footer={
        <View style={styles.footer}>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <Button label="Save" onPress={save} loading={busy} disabled={stepsBad} />
        </View>
      }>
      <BackLink label="Back" />
      <View style={{ gap: S.xs }}>
        <H2>Daily log</H2>
        <Small>Counts toward your score when the day closes. Anything you leave blank does not change the score.</Small>
      </View>
      {todayClosed ? <Notice>Today is closed: changes here won’t count toward today’s score.</Notice> : null}
      {loadError ? <Notice tone="error">{loadError}</Notice> : null}

      <FormGroup label="Last night’s sleep">
        {draft.sleep ? (
          <Card style={styles.sleep}>
            <LabeledSlider
              label="Bedtime"
              value={draft.sleep.bedtime}
              min={BEDTIME.min}
              max={BEDTIME.max}
              step={0.25}
              format={hm}
              onChange={(bedtime) => setDraft((d) => (d.sleep ? { ...d, sleep: { ...d.sleep, bedtime } } : d))}
            />
            <LabeledSlider
              label="Wake time"
              value={draft.sleep.wake}
              min={WAKE.min}
              max={WAKE.max}
              step={0.25}
              format={hm}
              onChange={(wake) => setDraft((d) => (d.sleep ? { ...d, sleep: { ...d.sleep, wake } } : d))}
            />
            <Text style={typo.bodySemibold} accessibilityLiveRegion="polite">
              Total {dur(hours ?? 0)}
            </Text>
            {oddSleep ? <Text style={styles.problem}>{oddSleep}</Text> : null}
          </Card>
        ) : (
          <Button label="Enter my sleep" variant="outline" onPress={() => change({ sleep: { bedtime: BEDTIME.initial, wake: WAKE.initial } })} />
        )}
      </FormGroup>

      <FormGroup label="Water">
        <Stepper
          name="water"
          label={draft.waterMl === null ? '—' : water(draft.waterMl)}
          decDisabled={draft.waterMl === 0}
          incDisabled={draft.waterMl !== null && draft.waterMl >= MAX_WATER_ML}
          onDec={() => change({ waterMl: Math.max(0, (draft.waterMl ?? WATER_STEP_ML) - WATER_STEP_ML) })}
          onInc={() => change({ waterMl: Math.min(MAX_WATER_ML, (draft.waterMl ?? 0) + WATER_STEP_ML) })}
        />
      </FormGroup>

      <FormGroup label="Steps">
        <Field
          value={draft.steps}
          onChangeText={(t) => change({ steps: t.replace(/\D/g, '') })}
          keyboardType="number-pad"
          returnKeyType="done"
          maxLength={6}
          placeholder="E.g. 6500"
          accessibilityLabel="Steps today"
        />
        {stepsBad ? <Text style={styles.problem}>Steps must be between 0 and {n0(MAX_STEPS)}.</Text> : null}
      </FormGroup>

      {smokes ? (
        <FormGroup label="Cigarettes">
          <CountStepper name="cigarettes" unit={['cigarette', 'cigarettes']} value={draft.cigarettes} onChange={(cigarettes) => change({ cigarettes })} />
        </FormGroup>
      ) : null}
      {hookah ? (
        <FormGroup label="Hookah">
          <CountStepper name="hookah" unit={['session', 'sessions']} value={draft.hookahSessions} onChange={(hookahSessions) => change({ hookahSessions })} />
        </FormGroup>
      ) : null}
      <FormGroup label="Alcohol">
        <CountStepper name="alcohol" unit={['drink', 'drinks']} value={draft.alcoholDrinks} onChange={(alcoholDrinks) => change({ alcoholDrinks })} />
      </FormGroup>

      <Pressable
        onPress={() => router.push('/workout/new')}
        accessibilityRole="button"
        accessibilityLabel="Add a workout for exercise"
        style={({ pressed }) => [styles.link, pressed && { opacity: 0.6 }]}>
        <Text style={typo.body}>Add exercise from Workout</Text>
        <Text style={[typo.body, { color: C.mute }]}>›</Text>
      </Pressable>
    </Screen>
  );
}

/** A slider dragged to an end gives 0 or 16 hours: said, not blocked (a night shift can be either). */
function sleepOdd(hours: number): string | null {
  if (hours < 3) return 'That looks very short; check your bedtime and wake time.';
  if (hours > 12) return 'That looks very long; check your bedtime and wake time.';
  return null;
}

/** A count that starts empty ("—"): − makes it "None" (none, which also counts), + one more. */
function CountStepper({ name, unit, value, onChange }: { name: string; unit: [one: string, many: string]; value: number | null; onChange: (v: number) => void }) {
  return (
    <Stepper
      name={name}
      label={value === null ? '—' : value === 0 ? 'None' : `${value} ${value === 1 ? unit[0] : unit[1]}`}
      decDisabled={value === 0}
      incDisabled={value !== null && value >= MAX_COUNT}
      onDec={() => onChange(Math.max(0, (value ?? 1) - 1))}
      onInc={() => onChange(Math.min(MAX_COUNT, (value ?? 0) + 1))}
    />
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: S.md },
  sleep: { gap: S.md },
  problem: { ...typo.small, color: C.error },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  footer: { paddingHorizontal: PAD, paddingVertical: S.sm, gap: S.sm },
});
