import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getHabits, saveHabits } from '@/data/profile';
import {
  BP,
  caffeineCurve,
  compareArms,
  ECE_CURRENT,
  fx,
  hm,
  hmin,
  labKpis,
  phase,
  PLAN_CONTROLS,
  runLab,
  smin,
  SOURCES,
  SUGGESTED,
  tenYearCloud,
} from '@/engine';
import type { DayPlan, TracePoint } from '@/engine';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { recordActivity } from '@/services/scoring';
import { LineChart } from '@/ui/charts';
import { Card, Ghost, H1, H3, LabeledSlider, Mono, Pill, Row, Screen, Small, useFlash } from '@/ui/components';
import { C, MONO, S } from '@/ui/theme';

/** Every 3 or 4 hours between a and b, labeled as clock times. */
const hourTicks = (a: number, b: number, step: number): [number, string][] => {
  const out: [number, string][] = [];
  for (let h = Math.ceil(a / step) * step; h <= b; h += step) out.push([h, hm(h)]);
  return out;
};

export default function LabScreen() {
  const { uid, profile } = useSignedIn();
  const [current, setCurrent] = useState<DayPlan>(ECE_CURRENT);
  const [changed, setChanged] = useState<DayPlan>(SUGGESTED);
  const [seed, setSeed] = useState(13);
  const [runs, setRuns] = useState(0);
  const [flashNode, flash] = useFlash();

  useEffect(() => {
    getHabits(uid).then(
      (h) => h && setCurrent(h),
      () => undefined,
    );
  }, [uid]);

  const run = useMemo(() => runLab(current, changed, seed), [current, changed, seed]);
  const k = labKpis(run);
  const exp = compareArms(
    run.XA.map((d) => d.tst),
    run.XB.map((d) => d.tst),
  );
  const cloud = useMemo(() => tenYearCloud(exp.diff, exp.se), [exp.diff, exp.se]);
  const banked = cloud.q[cloud.q.length - 1];

  const headline =
    k.sleepChanged > k.sleepNow + 0.05
      ? `Changed you sleeps ${Math.round((k.sleepChanged - k.sleepNow) * 60)} min longer a night.`
      : k.sleepChanged < k.sleepNow - 0.05
        ? `This change costs ${Math.round((k.sleepNow - k.sleepChanged) * 60)} min of sleep a night.`
        : 'This change barely moves your sleep.';

  const kpis: { name: string; value: string; was: string; better: boolean }[] = [
    { name: 'Falls asleep', value: hm(k.onChanged), was: 'current ' + hm(k.onNow), better: k.onChanged < k.onNow },
    { name: 'Total sleep, 14-day avg', value: hmin(k.sleepChanged), was: smin((k.sleepChanged - k.sleepNow) * 60) + ' vs current', better: k.sleepChanged > k.sleepNow },
    { name: 'Caffeine at lights out', value: Math.round(k.mgChanged) + ' mg', was: 'current ' + Math.round(k.mgNow) + ' mg', better: k.mgChanged < k.mgNow },
    { name: 'Sleep debt, day 14', value: fx(k.debtChanged) + ' h', was: 'current ' + fx(k.debtNow) + ' h', better: k.debtChanged < k.debtNow },
    {
      name: 'Focus-ready hours a day',
      value: fx(k.focusChanged) + ' h',
      was: (k.focusChanged - k.focusNow >= 0 ? '+' : '−') + Math.abs(k.focusChanged - k.focusNow).toFixed(1) + ' h vs current',
      better: k.focusChanged > k.focusNow,
    },
  ];

  // Caffeine in the body over one day.
  const curveNow = caffeineCurve(current),
    curveNew = caffeineCurve(changed);
  const caffTop = Math.ceil(Math.max(...curveNow.map((p) => p[1]), ...curveNew.map((p) => p[1])) / 50) * 50 || 50;

  // Sleep pressure against the two thresholds, last simulated day.
  const t0 = run.traceB[0][0],
    t1 = t0 + 26;
  const upTo = (tr: TracePoint[]) => tr.filter((p) => p[0] <= t1);
  const col = (tr: TracePoint[], i: 1 | 2 | 3): [number, number][] => upTo(tr).map((p) => [p[0], p[i]]);

  // Sleep debt across the 14-day arms.
  const debtTop = Math.ceil(Math.max(4, ...run.EA.map((d) => d.debt), ...run.EB.map((d) => d.debt)) / 2) * 2;

  const runExperiment = async () => {
    setSeed((s) => s + 1);
    setRuns((r) => r + 1);
    try {
      const fresh = await recordActivity(uid, { type: 'experiment_run', meta: { seed: seed + 1 } }, profile?.badges ?? []);
      if (fresh.length) flash((fresh.length > 1 ? 'Badges earned: ' : 'Badge earned: ') + fresh.join(', '));
    } catch (e) {
      flash(friendlyError(e));
    }
  };

  const saveAsUsual = async () => {
    try {
      await saveHabits(uid, changed);
      setCurrent(changed);
      flash('Saved as your usual day');
    } catch (e) {
      flash(friendlyError(e));
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <View style={{ gap: 6 }}>
          <Mono>Lab · two arms</Mono>
          <H1>{headline}</H1>
          <Small>Current arm: your usual day. Changed arm: the sliders below. Physiology runs in 5-minute steps.</Small>
        </View>

        <Row style={{ flexWrap: 'wrap', alignItems: 'stretch' }} gap={S.sm}>
          {kpis.map((x) => (
            <View key={x.name} style={styles.kpi}>
              <Small>{x.name}</Small>
              <Text style={styles.kpiValue}>{x.value}</Text>
              <Text style={[styles.kpiWas, x.better && { color: C.acc }]}>{x.was}</Text>
            </View>
          ))}
        </Row>

        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <H3>Caffeine in the body</H3>
            <Mono>PK · 1-compartment</Mono>
          </Row>
          <Small>
            At lights out you still carry {Math.round(k.mgNow)} mg now, {Math.round(k.mgChanged)} mg after the change. Half-life {changed.th} h.
          </Small>
          <LineChart
            series={[
              { points: curveNow, color: C.now },
              { points: curveNew, color: C.acc },
            ]}
            x={[6, 30]}
            y={[0, caffTop]}
            xTicks={hourTicks(6, 30, 3)}
            yTicks={[0, caffTop / 2, caffTop].map((v) => [v, v + ' mg'])}
            markers={[
              { x: current.bed, color: C.now },
              { x: changed.bed, color: C.acc },
            ]}
            left={52}
          />
          <Legend />
        </Card>

        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <H3>Sleep pressure and body clock</H3>
            <Mono>Two-process</Mono>
          </Row>
          <Small>
            Sleep starts when pressure S meets the upper threshold H. Caffeine lowers effective S; evening screens shift the clock{' '}
            {(phase(current) - BP.phi).toFixed(1)} h later now, {(phase(changed) - BP.phi).toFixed(1)} h after the change.
          </Small>
          <LineChart
            series={[
              { points: col(run.traceB, 2), color: C.ink, width: 1, dashed: true },
              { points: col(run.traceB, 3), color: C.ink, width: 1, dashed: true },
              { points: col(run.traceA, 1), color: C.now },
              { points: col(run.traceB, 1), color: C.acc },
            ]}
            x={[t0, t1]}
            y={[0, 1]}
            xTicks={hourTicks(t0, t1, 4)}
            yTicks={[
              [0.2, '0.2'],
              [0.5, '0.5'],
              [0.8, '0.8'],
            ]}
            left={34}
          />
          <Legend extra="Thresholds H and L" />
        </Card>

        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <H3>Recovery over 14 days</H3>
            <Mono>Sleep debt</Mono>
          </Row>
          <Small>
            After 14 days you carry {fx(k.debtNow)} h of sleep debt now, {fx(k.debtChanged)} h with the change.
          </Small>
          <LineChart
            series={[
              { points: run.EA.map((d, i): [number, number] => [i + 1, d.debt]), color: C.now },
              { points: run.EB.map((d, i): [number, number] => [i + 1, d.debt]), color: C.acc },
            ]}
            x={[1, run.EA.length]}
            y={[0, debtTop]}
            xTicks={[1, 4, 7, 10, 14].map((v) => [v, 'day ' + v])}
            yTicks={[0, debtTop / 2, debtTop].map((v) => [v, v + ' h'])}
            height={150}
          />
          <Small>
            Day 14: resting heart rate {Math.round(run.EB[run.EB.length - 1].rhr)} bpm and HRV {Math.round(run.EB[run.EB.length - 1].hrv)} ms with the change (now{' '}
            {Math.round(run.EA[run.EA.length - 1].rhr)} bpm, {Math.round(run.EA[run.EA.length - 1].hrv)} ms).
          </Small>
        </Card>

        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <H3>14-day n-of-1 experiment</H3>
            <Mono>Welch interval</Mono>
          </Row>
          <Small>{runs ? `Simulated run ${runs}` : 'Baseline run'}: two arms × 14 nights with nightly noise.</Small>
          <Row style={{ flexWrap: 'wrap' }} gap={S.sm}>
            <StatBox value={smin(exp.diff * 60)} label="effect on sleep per night" />
            <StatBox value={`${smin(exp.ci[0] * 60)} to ${smin(exp.ci[1] * 60)}`} label="95% confidence interval" />
            <StatBox value={exp.dz.toFixed(2)} label="effect size, Cohen’s d" />
            <StatBox value={Math.round(exp.pHelps * 100) + '%'} label="chance the change helps" />
          </Row>
          <Small>
            If you keep the change, you bank about {Math.round(banked[0])}–{Math.round(banked[4])} extra days of sleep over ten years (80% range). The range widens because
            adherence drifts.
          </Small>
          <Pill label="Run 14-day experiment" onPress={runExperiment} />
        </Card>

        <Card>
          <H3>Changed arm</H3>
          {PLAN_CONTROLS.map((g) => (
            <View key={g.group} style={{ gap: S.sm }}>
              <Mono>{g.group}</Mono>
              {g.controls.map((c) => (
                <LabeledSlider
                  key={c.key}
                  label={c.label}
                  hint={'now ' + c.format(current[c.key])}
                  value={changed[c.key]}
                  min={c.min}
                  max={c.max}
                  step={c.step}
                  format={c.format}
                  onCommit={(v) => setChanged((p) => ({ ...p, [c.key]: v }))}
                />
              ))}
            </View>
          ))}
          <Row style={{ flexWrap: 'wrap' }}>
            <Ghost small label="Reset to suggested" onPress={() => setChanged(SUGGESTED)} />
            <Ghost small label="Copy current" onPress={() => setChanged(current)} />
            <Ghost small label="Save as my usual day" onPress={saveAsUsual} />
          </Row>
        </Card>

        <Card>
          <H3>Models and sources</H3>
          <Small>Every number above comes from these. “Assumed” sizes are demo calibrations whose direction comes from the literature.</Small>
          {SOURCES.map((s) => (
            <View key={s.panel} style={styles.source}>
              <Text style={styles.sourcePanel}>{s.panel}</Text>
              <Text style={styles.sourceModel}>{s.model}</Text>
              <Small>{s.source}</Small>
            </View>
          ))}
        </Card>
      </Screen>
      {flashNode}
    </View>
  );
}

function Legend({ extra }: { extra?: string }) {
  return (
    <Row gap={S.lg} style={{ flexWrap: 'wrap' }}>
      <Row gap={6}>
        <View style={[styles.swatch, { backgroundColor: C.now }]} />
        <Small>Current</Small>
      </Row>
      <Row gap={6}>
        <View style={[styles.swatch, { backgroundColor: C.acc }]} />
        <Small>Changed</Small>
      </Row>
      {extra && (
        <Row gap={6}>
          <View style={[styles.swatch, { backgroundColor: C.ink, height: 1 }]} />
          <Small>{extra}</Small>
        </Row>
      )}
    </Row>
  );
}

function StatBox({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.kpi}>
      <Text style={styles.kpiValue}>{value}</Text>
      <Small>{label}</Small>
    </View>
  );
}

const styles = StyleSheet.create({
  kpi: { flexGrow: 1, flexBasis: 150, borderWidth: 1, borderColor: C.line, borderRadius: 6, padding: S.md, gap: 2 },
  kpiValue: { fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: C.ink, fontVariant: ['tabular-nums'] },
  kpiWas: { fontSize: 13, color: C.mute },
  swatch: { width: 14, height: 3, borderRadius: 2 },
  source: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.sm, gap: 2 },
  sourcePanel: { fontSize: 14, color: C.ink, fontWeight: '500' },
  sourceModel: { fontSize: 12, color: C.ink, fontFamily: MONO },
});
