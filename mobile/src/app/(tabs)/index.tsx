import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { FutureCardView } from '@/components/FutureCardView';
import type { FutureCard } from '@/data/types';
import {
  agentTrace,
  applySuggestion,
  CHIPS,
  defaultLever,
  describeLever,
  DISCLAIMER,
  dur,
  fx,
  hm,
  HORIZONS,
  LEVER_RANGES,
  METRICS,
  MIN_NIGHTS,
  rankChanges,
  realityCheck,
  sg,
  simulateWhatIf,
  sleepLevel,
  summarize,
} from '@/engine';
import type { Lever, Metric, Night, PersonalModel, WhatIfRun, WhatIfSummary } from '@/engine';
import { usePersonalModel } from '@/hooks/usePersonalModel';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { ai, aiMode } from '@/services/ai';
import { recordActivity } from '@/services/scoring';
import type { ActivityMeta } from '@/services/scoring';
import { FanChart, Sparkline } from '@/ui/charts';
import { Body, Card, Ghost, H1, H3, LabeledSlider, Mono, Notice, Pill, Row, Screen, Segmented, Small, Stat, Step, useFlash } from '@/ui/components';
import { C, MONO, S } from '@/ui/theme';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const asDate = (iso: string) => new Date(`${iso}T12:00:00`);

export default function TodayScreen() {
  const router = useRouter();
  const { uid, profile } = useSignedIn();
  const { model, nights, dates, usingPersona, logged } = usePersonalModel(uid);

  const [picked, setPicked] = useState<Lever | null>(null);
  const lever = useMemo(() => picked ?? defaultLever(model), [picked, model]);
  const run = useMemo(() => simulateWhatIf(model, lever), [model, lever]);
  const summary = useMemo(() => summarize(run), [run]);

  const [metric, setMetric] = useState<Metric>('sl');
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [flashNode, flash] = useFlash();

  useEffect(() => {
    let live = true;
    ai.explain(describeLever(model, lever), summary).then(
      (text) => live && setExplanation(text),
      () => live && setExplanation(null),
    );
    return () => {
      live = false;
    };
  }, [model, lever, summary]);

  const score = async (meta: ActivityMeta) => {
    try {
      const fresh = await recordActivity(uid, { type: 'simulation_run', meta }, profile?.badges ?? []);
      if (fresh.length) flash((fresh.length > 1 ? 'Badges earned: ' : 'Badge earned: ') + fresh.join(', '));
    } catch (e) {
      flash(friendlyError(e));
    }
  };

  const ask = async (q: string) => {
    const text = q.trim();
    if (!text) return;
    setAsking(true);
    setRefusal(null);
    try {
      const res = await ai.parseWhatIf(text, lever);
      if (res.refused) {
        setRefusal(res.refused);
        return;
      }
      setPicked(res.lever);
      void score({ horizon: res.lever.h, source: 'question' });
    } catch (e) {
      setRefusal(friendlyError(e));
    } finally {
      setAsking(false);
    }
  };

  const patch = (p: Partial<Lever>) => setPicked({ ...lever, ...p });
  const card = futureCard(model, run, summary, lever);
  const year = new Date().getFullYear();
  const horizon = HORIZONS.find((h) => h.days === lever.h)?.label ?? '';

  const dataRows: [string, number[], string][] = [
    ['Sleep', nights.map((d) => d.sl), dur(model.base.sl).replace(' min', 'm').replace(' h ', 'h ')],
    ['Last caffeine', nights.map((d) => -d.c), hm(model.base.c)],
    ['Screen off', nights.map((d) => -d.s), hm(model.base.s)],
    ['Focus', nights.map((d) => d.fo), fx(model.base.fo) + ' h'],
    ['Energy', nights.map((d) => d.en), Math.round(model.base.en) + '/100'],
  ];

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <View style={{ gap: 6 }}>
          <Mono>Today</Mono>
          <H1>What if you repeated today for 10 years?</H1>
          <Small>
            {profile?.persona === 'ece'
              ? 'Ece, 26, product designer · 30 synthetic nights'
              : usingPersona
                ? `Running on Ece’s synthetic nights until you log ${MIN_NIGHTS} of your own (${logged} so far).`
                : `Your last ${nights.length} logged nights.`}
          </Small>
        </View>

        <Card>
          <Step n="01" title="Your data" />
          {dataRows.map(([label, values, value]) => (
            <Row key={label} gap={S.md}>
              <Small style={{ width: 96 }}>{label}</Small>
              <Sparkline values={values} />
              <Text style={styles.sparkValue}>{value}</Text>
            </Row>
          ))}
        </Card>

        <Card>
          <Step n="02" title="What if?" />
          <Row>
            <TextInput
              style={styles.ask}
              value={question}
              onChangeText={setQuestion}
              placeholder="e.g. What if I stop coffee at 14:00?"
              placeholderTextColor={C.faint}
              returnKeyType="go"
              onSubmitEditing={() => ask(question)}
            />
            <Pill label="Ask" onPress={() => ask(question)} loading={asking} style={{ paddingHorizontal: 18 }} />
          </Row>
          <Row style={{ flexWrap: 'wrap' }}>
            {CHIPS.map((c) => (
              <Ghost
                key={c}
                small
                label={c}
                onPress={() => {
                  setQuestion(c);
                  void ask(c);
                }}
              />
            ))}
          </Row>
          {refusal && <Notice tone="error">{refusal}</Notice>}
          <LabeledSlider {...LEVER_RANGES.c} hint={`now avg ${hm(model.base.c)}`} value={lever.c} format={hm} onCommit={(c) => patch({ c })} />
          <LabeledSlider {...LEVER_RANGES.s} hint={`now avg ${hm(model.base.s)}`} value={lever.s} format={hm} onCommit={(s) => patch({ s })} />
          <LabeledSlider
            {...LEVER_RANGES.r}
            hint={`now ±${Math.round(model.base.sd * 60)} min`}
            value={lever.r}
            format={(v) => '±' + Math.round(v * 60) + ' min'}
            onCommit={(r) => patch({ r })}
          />
          <Small>Horizon</Small>
          <Segmented
            options={HORIZONS.map((h) => ({ value: h.days, label: h.label }))}
            value={lever.h}
            onChange={(h) => {
              patch({ h });
              void score({ horizon: h, source: 'horizon' });
            }}
          />
        </Card>

        <Card>
          <Step n="03" title="Two futures" />
          <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <View>
              <Small>Projection reaches</Small>
              <Text style={styles.year}>{lever.h === 3650 ? year + 10 : lever.h === 365 ? 'month 12' : 'day 14'}</Text>
            </View>
            <Segmented options={METRICS.map((m) => ({ value: m.key, label: m.label }))} value={metric} onChange={setMetric} />
          </Row>
          <Twin title="Current you" subtitle="If you repeat today as it is" color={C.now}>
            <FanChart run={run} metric={metric} timeline="now" baseline={model.base[metric]} />
          </Twin>
          <Twin title="Changed you" subtitle="If you keep the one change" color={C.acc}>
            <FanChart run={run} metric={metric} timeline="neu" baseline={model.base[metric]} />
          </Twin>
          <Small>Dark band: the middle 50% of outcomes. Light cloud: 80%. The cloud widens over time because the future is less certain than today.</Small>
          <Row style={{ flexWrap: 'wrap', alignItems: 'flex-start' }} gap={S.lg}>
            <Stat accent value={`${Math.round(summary.perNightMin[0])} to ${Math.round(summary.perNightMin[1])} min`} label="extra sleep per night" />
            <Stat value={totalText(summary)} label={`total extra sleep over ${horizon}`} />
            <Stat value={`${Math.round(summary.focusHours[0])}–${Math.round(summary.focusHours[1])} h`} label="extra focus hours (workdays)" />
            <Stat value={`${sg(Math.round(summary.energy[0]))} to ${sg(Math.round(summary.energy[1]))}`} label="energy score, out of 100" />
          </Row>
          {explanation && <Body>{explanation}</Body>}
          <View style={styles.trace}>
            <Small style={{ color: C.ink, fontWeight: '500' }}>Agent trace</Small>
            {agentTrace(model, lever).map(([agent, text]) => (
              <Row key={agent} gap={S.sm} style={{ alignItems: 'flex-start' }}>
                <Mono style={{ width: 112, lineHeight: 20 }}>{agent}</Mono>
                <Small style={{ flex: 1, color: C.ink }}>{text}</Small>
              </Row>
            ))}
            <Small style={{ fontSize: 12 }}>
              {aiMode === 'mock'
                ? 'Demo: the question is parsed by rules on the phone; in the product the intake agent runs on Muse Glimmer.'
                : 'The question was parsed by the AI service. Every number above comes from code.'}
            </Small>
          </View>
        </Card>

        <Card>
          <Step n="04" title="Future me card" />
          <FutureCardView card={card} />
          <Small>Levels and ranges, not health promises. The card follows the scenario above.</Small>
          <Pill label="Share to feed" onPress={() => router.push({ pathname: '/post/new', params: { card: JSON.stringify(card) } })} />
        </Card>

        <RealityCheck
          model={model}
          nights={nights}
          dates={dates}
          onApply={(key) => {
            patch(applySuggestion(lever, key));
            void score({ horizon: lever.h, source: 'reality_check' });
            flash('Applied to the simulation above');
          }}
        />

        <Card>
          <H3>Which single change gains you the most sleep?</H3>
          <Small>Extra sleep per night, posterior median</Small>
          <RankBars model={model} />
          <View style={{ gap: 6 }}>
            {(['c', 's', 'd'] as const).map((k) => {
              const p = model.P[k];
              const name = { c: 'Caffeine', s: 'Screen', d: 'Bedtime spread' }[k];
              return (
                <Small key={k}>
                  <Text style={{ color: C.ink, fontFamily: MONO }}>
                    {fx(p.m, 2)} ± {fx(p.s, 2)}
                  </Text>
                  {`  ${name}: prior ${fx(p.mu, 2)}, your data ${fx(p.bh, 2)} · h sleep / h`}
                </Small>
              );
            })}
          </View>
          <Small>Literature first, then you: priors are down-weighted with a₀ = 0.3, so your own nights get a real say.</Small>
        </Card>

        <Small>{DISCLAIMER}</Small>
      </Screen>
      {flashNode}
    </View>
  );
}

function Twin({ title, subtitle, color, children }: { title: string; subtitle: string; color: string; children: ReactNode }) {
  return (
    <View style={{ gap: 2 }}>
      <Row gap={8}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
        <H3 style={{ fontSize: 17 }}>{title}</H3>
      </Row>
      <Small>{subtitle}</Small>
      {children}
    </View>
  );
}

function totalText(s: WhatIfSummary): string {
  return `${Math.round(s.total.lo)}–${Math.round(s.total.hi)} ${s.total.unit}`;
}

function futureCard(m: PersonalModel, run: WhatIfRun, s: WhatIfSummary, lever: Lever): FutureCard {
  const level = sleepLevel(m, run);
  const year = new Date().getFullYear();
  const change = describeLever(m, lever);
  return {
    year: lever.h === 3650 ? String(year + 10) : lever.h === 365 ? String(year + 1) : '+2 weeks',
    level: level.name,
    levelScore: level.score,
    perNight: `+${Math.round(Math.max(0, s.perNightMin[0]))}–${Math.round(s.perNightMin[1])} min`,
    total: totalText(s),
    energy: `${sg(Math.round(s.energy[0]))}–${Math.round(s.energy[1])}`,
    change: change === 'What if I change nothing?' ? 'no change' : 'one change: ' + change.replace('What if: ', '').replace(/\?$/, ''),
  };
}

function RankBars({ model }: { model: PersonalModel }) {
  const rows = rankChanges(model);
  const max = Math.max(...rows.map((r) => r.minutes), 1);
  return (
    <View style={{ gap: 8 }}>
      {rows.map((r) => (
        <Row key={r.label} gap={S.sm}>
          <Small style={{ width: 150, color: C.ink }}>{r.label}</Small>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.max(2, (r.minutes / max) * 100)}%` }]} />
          </View>
          <Text style={styles.rankValue}>
            {r.minutes >= 0 ? '+' : '−'}
            {Math.abs(Math.round(r.minutes))} min
          </Text>
        </Row>
      ))}
    </View>
  );
}

/** The demo's "Bad day? Reality check": tap a night, see the single change that would have helped most. */
function RealityCheck({ model, nights, dates, onApply }: { model: PersonalModel; nights: Night[]; dates: string[]; onApply: (key: 'c' | 's' | 'r') => void }) {
  const last = nights.length - 1;
  const [sel, setSel] = useState(last);
  const [fix, setFix] = useState(false);
  const i = Math.min(sel, last);
  const d = nights[i];
  const rc = realityCheck(model, d);
  const from = Math.max(0, nights.length - 14);
  const label = (k: number) => {
    if (k === last) return 'last night';
    const dt = asDate(dates[k]);
    return `${WEEKDAYS[dt.getDay()]} ${MONTHS[dt.getMonth()]} ${dt.getDate()}`;
  };

  return (
    <Card>
      <H3>Bad day? Reality check.</H3>
      <Small>The last 14 days. Black bars are under 6 hours of sleep, red ones over 7. Tap a day.</Small>
      <Row gap={4} style={{ height: 96, alignItems: 'flex-end' }}>
        {nights.slice(from).map((n, j) => {
          const k = from + j;
          return (
            <Pressable
              key={k}
              accessibilityLabel={`${label(k)}: ${dur(n.sl)} sleep`}
              onPress={() => {
                setSel(k);
                setFix(false);
              }}
              style={[styles.day, k === i && styles.daySelected]}>
              <View style={{ flex: 1, justifyContent: 'flex-end', width: '100%' }}>
                <View
                  style={{
                    height: `${Math.max(4, ((n.sl - 3.5) / 5.5) * 100)}%` as `${number}%`,
                    backgroundColor: n.sl < 6 ? C.ink : n.sl >= 7 ? C.acc : C.faint,
                    borderRadius: 2,
                  }}
                />
              </View>
              <Text style={styles.dayLabel}>{k === last ? 'Last' : WEEKDAYS[asDate(dates[k]).getDay()]}</Text>
            </Pressable>
          );
        })}
      </Row>

      <View style={styles.panel}>
        <H3>{rc.bad ? 'Reality check' : d.sl >= 7 ? 'Good day.' : 'Not bad.'}</H3>
        <Small>
          {label(i)} · sleep {dur(d.sl)} · caffeine {hm(d.c)} · screen {hm(d.s)} · bed {hm(d.b)}
        </Small>
        {!rc.bad ? (
          <Body>{d.sl >= 7 ? 'This night is you at your best. Share it with a Future me card.' : `An average day. Biggest lever: ${rc.best.toLowerCase()}.`}</Body>
        ) : (
          <>
            <Body>
              {fix
                ? `Biggest single lever: ${rc.best.toLowerCase()}. That night you would have slept roughly ${Math.round(rc.gl * 60)}–${Math.round(rc.gh * 60)} min longer.`
                : 'Rough night. It happens. Which single change would have made the biggest difference?'}
            </Body>
            <Bar name="Sleep" v={d.sl} lo={d.sl + rc.gl} hi={d.sl + rc.gh} max={9} fix={fix} unit={(v) => fx(v) + ' h'} />
            <Bar name="Focus" v={d.fo} lo={rc.focus[0]} hi={rc.focus[1]} max={6} fix={fix} unit={(v) => fx(v) + ' h'} />
            <Bar name="Energy" v={d.en} lo={rc.energy[0]} hi={rc.energy[1]} max={100} fix={fix} unit={(v) => String(Math.round(v))} />
            <Small>{fix ? 'Black line: what happened. Red box: likely range with one change (80%).' : 'The black line is what actually happened that day.'}</Small>
            {fix ? <Ghost label="Take this to the simulation ↗" onPress={() => onApply(rc.key)} /> : <Pill label="Change just one thing?" onPress={() => setFix(true)} />}
          </>
        )}
      </View>
    </Card>
  );
}

function Bar({ name, v, lo, hi, max, fix, unit }: { name: string; v: number; lo: number; hi: number; max: number; fix: boolean; unit: (v: number) => string }) {
  const p = (x: number) => `${Math.min(100, Math.max(0, (x / max) * 100))}%` as `${number}%`;
  return (
    <Row gap={S.sm}>
      <Small style={{ width: 56, color: C.ink }}>{name}</Small>
      <View style={styles.barTrack}>
        <View style={[styles.barValue, { width: p(v) }]} />
        {fix && <View style={[styles.barRange, { left: p(lo), width: `${Math.max(1, ((hi - lo) / max) * 100)}%` as `${number}%` }]} />}
      </View>
      <Text style={styles.rankValue}>{fix ? `${unit(lo)}–${unit(hi)}` : unit(v)}</Text>
    </Row>
  );
}

const styles = StyleSheet.create({
  sparkValue: { width: 64, textAlign: 'right', fontSize: 14, color: C.ink, fontVariant: ['tabular-nums'] },
  ask: { flex: 1, borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: S.lg, minHeight: 46, fontSize: 15, color: C.ink },
  year: { fontSize: 34, lineHeight: 38, letterSpacing: -1, color: C.ink },
  trace: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.md, gap: 6 },
  track: { flex: 1, height: 8, backgroundColor: C.soft, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: C.acc, borderRadius: 4 },
  rankValue: { minWidth: 64, textAlign: 'right', fontSize: 13, color: C.ink, fontVariant: ['tabular-nums'] },
  day: { flex: 1, height: '100%', alignItems: 'center', gap: 4, paddingTop: 4, borderRadius: 4 },
  daySelected: { backgroundColor: C.soft },
  dayLabel: { fontSize: 10, color: C.mute },
  panel: { borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.md, gap: S.sm },
  barTrack: { flex: 1, height: 14, backgroundColor: C.soft, borderRadius: 3, overflow: 'hidden', justifyContent: 'center' },
  barValue: { position: 'absolute', left: 0, top: 6, height: 2, backgroundColor: C.ink },
  barRange: { position: 'absolute', top: 0, bottom: 0, backgroundColor: C.acc, opacity: 0.35 },
});
