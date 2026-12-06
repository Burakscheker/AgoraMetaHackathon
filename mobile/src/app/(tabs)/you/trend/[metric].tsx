import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useToday } from '@/lib/useToday';
import {
  change30,
  formatChange,
  formatValue,
  headline,
  isMetric,
  lastDays,
  METRIC,
  METRIC_IDS,
  SLEEP_TARGET_H,
  stats,
  target,
  useMetricSeries,
} from '@/features/you/metrics';
import type { MetricId } from '@/features/you/metrics';
import { TrendChart } from '@/features/you/TrendChart';
import { WeightModal } from '@/features/you/WeightModal';
import { useSignedIn } from '@/lib/auth';
import { daysAgo, fromIso, MONTHS_LONG } from '@/lib/dates';
import { friendlyError } from '@/lib/errors';
import { n0, n1 } from '@/lib/format';
import { BackLink, Button, EmptyState, H2, Notice, Row, Screen, SegmentBar, Tag, useFlash } from '@/ui/components';
import { C, F, num, RADIUS, S, typo } from '@/ui/theme';

type Period = 7 | 30 | 90;

const PERIODS: readonly { value: Period; label: string }[] = [
  { value: 7, label: '7 gün' },
  { value: 30, label: '30 gün' },
  { value: 90, label: '90 gün' },
];

const TABS = METRIC_IDS.map((m) => ({ value: m, label: METRIC[m].tab }));

/** What to do when a period has fewer than two values. */
const EMPTY: Record<MetricId, { title: string; body: string }> = {
  kalori: {
    title: 'Bu dönemde yeterli öğün kaydı yok',
    body: 'Grafik için en az iki bitmiş günün öğünleri gerekir. Yemek sekmesinden öğün ekledikçe günlük kalorin, gün bitince burada görünür.',
  },
  kilo: { title: 'Grafik için en az iki tartı gerekir', body: 'Aşağıdan bugünkü kilonu gir; her gün bir ölçüm kaydedilir.' },
  nabiz: { title: 'Bu dönemde veri yok', body: 'Nabız için telefon ya da saat bağlantısı henüz yok.' },
  uyku: { title: 'Bu dönemde yeterli uyku kaydı yok', body: 'Günlük kayıttan dün geceki uykunu gir; günü kapattığında uyku burada görünür.' },
};

/** "6 Kasım". */
function dayLong(iso: string): string {
  const d = fromIso(iso);
  return `${d.getDate()} ${MONTHS_LONG[d.getMonth()]}`;
}

/** 7 gün / 30 gün / 90 gün: 36px chips with a 44px touch area. */
function PeriodChips({ value, onChange }: { value: Period; onChange: (p: Period) => void }) {
  return (
    <View style={styles.chips}>
      {PERIODS.map((p) => {
        const on = p.value === value;
        return (
          <Pressable
            key={p.value}
            onPress={() => onChange(p.value)}
            hitSlop={{ top: 4, bottom: 4 }}
            accessibilityRole="button"
            accessibilityLabel={`Son ${p.label}`}
            accessibilityState={{ selected: on }}
            style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && !on && { opacity: 0.6 }]}>
            <Text style={[typo.smallMedium, { color: on ? C.white : C.ink }, on && { fontFamily: F.semibold }]}>{p.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function StatTile({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value} ${unit}`}>
      <Text style={[typo.small, { lineHeight: 16 }]}>{label}</Text>
      <Text style={styles.statValue} numberOfLines={1}>
        {value}
        <Text style={styles.statUnit}> {unit}</Text>
      </Text>
    </View>
  );
}

export default function TrendScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ metric: string }>();
  const metric: MetricId = isMetric(params.metric) ? params.metric : 'kalori';
  const { uid } = useSignedIn();
  const today = useToday();
  const data = useMetricSeries(uid, 90, today);
  const [period, setPeriod] = useState<Period>(30);
  const [weighing, setWeighing] = useState(false);
  const [flashNode, flash] = useFlash();

  const info = METRIC[metric];
  const unit = info.unit;
  const fmt = (v: number) => formatValue(metric, v);
  const all = data.series[metric];
  const loading = data.loading[metric];
  const points = lastDays(all, period, today);
  const now = headline(metric, all, today);
  const change = change30(metric, all, today);
  const summary = points.length >= 2 ? stats(points) : null;
  const goal = target(metric, data.setup);
  const from = daysAgo(period - 1, fromIso(today));
  const lastKg = headline('kilo', data.series.kilo, today);
  const nightsReached = lastDays(data.series.uyku, 7, today).filter((p) => p.value >= SLEEP_TARGET_H).length;

  const basis = info.latest ? 'son ölçüm' : 'son 7 gün ortalaması';
  const caption = loading ? 'yükleniyor' : now === null ? (info.latest ? 'henüz ölçüm yok' : 'son 7 günde kayıt yok') : basis;
  const chartLabel =
    points.length >= 2
      ? `${info.title}${info.sample ? ' (örnek veri)' : ''}, ${dayLong(from)} ile ${dayLong(today)} arası: ` +
        `${fmt(points[0].value)} ${unit} ile başladı, ${fmt(points[points.length - 1].value)} ${unit} ile bitti`
      : '';

  return (
    <Screen gap={14} contentStyle={{ paddingTop: S.md }} overlay={flashNode}>
      <BackLink label="Bugün" />
      <H2>Değişimin</H2>
      <SegmentBar options={TABS} value={metric} onChange={(m) => router.setParams<'/you/trend/[metric]'>({ metric: m })} />
      {data.error ? <Notice tone="error">{friendlyError(data.error)}</Notice> : null}

      <View style={styles.head}>
        <View style={styles.headText}>
          <View style={styles.bigRow}>
            <Text style={styles.big}>{now === null || loading ? '—' : fmt(now)}</Text>
            <Text style={[typo.body, { color: C.mute }]}>{unit}</Text>
          </View>
          <Text style={styles.caption}>
            {caption}
            {!loading && now !== null && change !== null ? (
              <>
                {' · '}
                <Text style={styles.strong}>
                  {formatChange(metric, change)} {unit}
                </Text>
                {' 30 günde'}
              </>
            ) : null}
          </Text>
        </View>
        {/* Tag aligns itself to the start; the wrapper lets the row put it at the bottom. */}
        {info.sample ? (
          <View>
            <Tag label="Örnek" />
          </View>
        ) : null}
      </View>

      <PeriodChips value={period} onChange={setPeriod} />

      {loading ? (
        <View style={styles.chartBox}>
          <ActivityIndicator color={C.ink} />
        </View>
      ) : points.length >= 2 ? (
        <TrendChart
          points={points}
          from={from}
          to={today}
          format={fmt}
          digits={info.digits}
          target={goal === null ? null : { value: goal, label: `${info.digits ? n1(goal, info.digits, true) : n0(goal)} ${unit}` }}
          accessibilityLabel={chartLabel}
        />
      ) : (
        <EmptyState
          title={EMPTY[metric].title}
          body={EMPTY[metric].body}
          action={
            metric === 'kalori' ? (
              <Button label="Öğün ekle" variant="outline" size="md" onPress={() => router.push('/food')} />
            ) : metric === 'uyku' ? (
              <Button label="Günlük kayda gir" variant="outline" size="md" onPress={() => router.push('/log')} />
            ) : undefined
          }
        />
      )}

      {summary ? (
        <Row gap={S.sm} style={{ alignItems: 'stretch' }}>
          <StatTile label="Ortalama" value={fmt(summary.avg)} unit={unit} />
          <StatTile label="En düşük" value={fmt(summary.min)} unit={unit} />
          <StatTile label="En yüksek" value={fmt(summary.max)} unit={unit} />
        </Row>
      ) : null}

      {metric === 'kalori' ? (
        <Notice tone="tip" title="Öğün kayıtlarından">
          Kalori, girdiğin öğünlerden hesaplanır; bugün, gün bitince eklenir. Kaydedilmeyen bir öğün o günün değerini düşürür.
        </Notice>
      ) : null}
      {metric === 'kilo' ? <Button label="Bugünkü kilonu gir" variant="outline" onPress={() => setWeighing(true)} /> : null}
      {metric === 'nabiz' ? (
        <Notice tone="tip" title="Örnek veri">
          Nabız için telefon ya da saat bağlantısı henüz yok; bu grafik örnektir.
        </Notice>
      ) : null}
      {metric === 'uyku' ? (
        <Notice tone="tip" title="Uyku kayıtlarından">
          {`Hedefin gecede ${SLEEP_TARGET_H} saat. Son 7 gecenin ${nightsReached} tanesinde hedefe ulaştın.`}
        </Notice>
      ) : null}

      <WeightModal
        visible={weighing}
        uid={uid}
        placeholder={lastKg === null ? undefined : n1(lastKg)}
        onClose={() => setWeighing(false)}
        onSaved={(kg) => {
          setWeighing(false);
          flash(`Kilon kaydedildi: ${n1(kg)} kg`);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: S.sm },
  headText: { flexShrink: 1, gap: 2 },
  bigRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  big: { ...num(40, 'extrabold'), lineHeight: 44 },
  caption: { ...typo.small, lineHeight: 16 },
  strong: { fontFamily: F.semibold, color: C.ink },
  chips: { flexDirection: 'row', gap: S.sm },
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.faint,
    backgroundColor: C.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: C.ink, borderColor: C.ink },
  chartBox: { height: 200, alignItems: 'center', justifyContent: 'center' },
  stat: { flex: 1, gap: 2, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderColor: C.line, borderRadius: RADIUS.card, backgroundColor: C.card },
  statValue: { ...num(17, 'bold'), lineHeight: 22 },
  statUnit: { fontFamily: F.medium, fontSize: 12, color: C.mute },
});
