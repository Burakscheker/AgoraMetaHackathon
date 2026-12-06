import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { n0, n1 } from '@/lib/format';
import { EVIDENCE_LABEL, LAB_GUIDE } from '@/services/labRanges';
import type { Evidence } from '@/services/labRanges';
import { LAB_STATUS_LABEL } from '@/services/labs';
import type { LabStatus, LabValue } from '@/services/labs';
import { Card, Tag } from '@/ui/components';
import { Glyph } from '@/ui/icons';
import { C, S, typo } from '@/ui/theme';

/** The design's status chips: outlined when normal, yellow when borderline, black at risk. */
export const STATUS_TONE: Record<LabStatus, 'outline' | 'yellow' | 'ink'> = { normal: 'outline', borderline: 'yellow', risk: 'ink' };

const EVIDENCE_TONE: Record<Evidence, 'ink' | 'soft' | 'outline'> = { strong: 'ink', moderate: 'soft', limited: 'outline' };

const pct = (v: number, [lo, hi]: [number, number]) => `${Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100))}%` as const;

/** The value on a bar: the standard range in gray, the optimal part of it in ink, the value as a dot. */
function RangeBar({ value, item }: { value: LabValue; item: (typeof LAB_GUIDE)[keyof typeof LAB_GUIDE] }) {
  const band = (b: [number, number]) => ({ left: pct(b[0], item.scale), width: `${((b[1] - b[0]) / (item.scale[1] - item.scale[0])) * 100}%` as const });
  return (
    <View style={styles.bar} accessible accessibilityLabel={`${value.display}. Standard ${item.standard}, optimal ${item.optimal}.`}>
      <View style={[styles.band, styles.standard, band(item.standardBand)]} />
      <View style={[styles.band, styles.optimal, band(item.optimalBand)]} />
      <View style={[styles.dot, { left: pct(value.value, item.scale) }]} />
    </View>
  );
}

/** "Down 9 mg/dL from 151 at your last test", and whether that is the good direction. */
function Trend({ value, higherIsBetter }: { value: LabValue; higherIsBetter: boolean }) {
  if (value.previous === undefined) return null;
  const diff = value.value - value.previous;
  const unit = value.id === 'hba1c' ? '%' : ' mg/dL';
  const fmt = (x: number) => (value.id === 'hba1c' ? n1(x) : n0(x));
  if (Math.abs(diff) < (value.id === 'hba1c' ? 0.05 : 0.5)) return <Text style={typo.small}>{`Same as your last test (${fmt(value.previous)}${unit}).`}</Text>;
  const better = diff > 0 === higherIsBetter;
  return (
    <View style={styles.trend}>
      <Tag label={better ? 'Better' : 'Worse'} tone={better ? 'pale' : 'soft'} />
      <Text style={[typo.small, { flex: 1 }]}>{`${diff < 0 ? 'Down' : 'Up'} ${fmt(Math.abs(diff))}${unit} from ${fmt(value.previous)}${unit} at your last test.`}</Text>
    </View>
  );
}

/** One value, explained: where it sits, how it changed, what it means and what helps. */
export function LabMarkerCard({ value }: { value: LabValue }) {
  const item = LAB_GUIDE[value.id];
  const [open, setOpen] = useState(value.status !== 'normal');
  const meaning = value.optimal ? item.meaning.optimal : item.meaning[value.status];
  return (
    <Card style={styles.card}>
      <View style={styles.head}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={typo.bodySemibold}>{value.label}</Text>
          <Text style={typo.small}>{item.what}</Text>
        </View>
        <View style={styles.right}>
          <Text style={[typo.bodySemibold, styles.tabular]}>{value.display}</Text>
          <View style={styles.tags}>
            {value.optimal ? <Tag label="Optimal" tone="pale" /> : null}
            <Tag label={LAB_STATUS_LABEL[value.status]} tone={STATUS_TONE[value.status]} />
          </View>
        </View>
      </View>

      <RangeBar value={value} item={item} />
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, styles.standard]} />
          <Text style={typo.small}>{`Standard ${item.standard}`}</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.swatch, styles.optimal]} />
          <Text style={typo.small}>{`Optimal ${item.optimal}`}</Text>
        </View>
      </View>
      <Trend value={value} higherIsBetter={item.higherIsBetter} />

      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        hitSlop={6}
        style={({ pressed }) => [styles.toggle, pressed && { opacity: 0.6 }]}>
        <Text style={typo.smallMedium}>{open ? 'Hide details' : 'What it means and what helps'}</Text>
        <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          <Glyph name="chevronRight" size={14} color={C.mute} />
        </View>
      </Pressable>

      {open ? (
        <View style={{ gap: S.md }}>
          <View style={{ gap: 4 }}>
            <Text style={typo.bodySemibold}>What it means</Text>
            <Text style={typo.body}>{meaning}</Text>
          </View>
          <View style={{ gap: S.sm }}>
            <Text style={typo.bodySemibold}>{value.optimal ? 'Keeping it there' : 'Next steps'}</Text>
            {item.steps.map((step) => (
              <View key={step.text} style={styles.step}>
                <Text style={typo.body}>{step.text}</Text>
                <Tag label={EVIDENCE_LABEL[step.evidence]} tone={EVIDENCE_TONE[step.evidence]} />
              </View>
            ))}
          </View>
          <Text style={typo.small}>{`Ranges: ${item.source}.`}</Text>
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: S.md },
  head: { flexDirection: 'row', gap: S.md, alignItems: 'flex-start' },
  right: { alignItems: 'flex-end', gap: 6 },
  tags: { flexDirection: 'row', gap: 6 },
  tabular: { fontVariant: ['tabular-nums'] },
  bar: { height: 10, borderRadius: 5, backgroundColor: C.track, marginVertical: 4 },
  band: { position: 'absolute', top: 0, bottom: 0, borderRadius: 5 },
  standard: { backgroundColor: '#CFCFC8' },
  optimal: { backgroundColor: C.dark },
  dot: { position: 'absolute', top: -4, width: 18, height: 18, marginLeft: -9, borderRadius: 9, backgroundColor: C.yellow, borderWidth: 2, borderColor: C.ink },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: S.md, rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  trend: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  step: { gap: 6, alignItems: 'flex-start', paddingBottom: S.xs },
});
