import { StyleSheet, Text, View } from 'react-native';

import type { FutureCard } from '@/data/types';
import { Meter } from '@/ui/components';
import { C, S } from '@/ui/theme';

/** The shareable "Future me" card: levels and ranges, not health promises. */
export function FutureCardView({ card, compact }: { card: FutureCard; compact?: boolean }) {
  return (
    <View style={[styles.card, compact && { padding: S.md }]}>
      <View style={styles.top}>
        <View>
          <Text style={styles.label}>Future me</Text>
          <Text style={styles.year}>{card.year}</Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <Text style={styles.label}>Sleep level</Text>
          <Text style={styles.level}>{card.level}</Text>
          <Meter filled={card.levelScore} color={C.bg} />
        </View>
      </View>
      <View style={styles.rows}>
        <Line value={card.perNight} label="sleep per night" />
        <Line value={card.total} label="extra sleep, in total" />
        <Line value={card.energy} label="energy score" />
      </View>
      <Text style={styles.change}>HealthOps · {card.change}</Text>
      <Text style={styles.fine}>A forecast range, not a health promise.</Text>
    </View>
  );
}

function Line({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: S.sm }}>
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.valueLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: C.acc, borderRadius: 10, padding: S.lg, gap: S.md },
  top: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { color: C.bg, opacity: 0.85, fontSize: 13 },
  year: { color: C.bg, fontSize: 40, lineHeight: 44, letterSpacing: -1.5 },
  level: { color: C.bg, fontSize: 18 },
  rows: { gap: 4 },
  value: { color: C.bg, fontSize: 18, fontWeight: '500' },
  valueLabel: { color: C.bg, opacity: 0.85, fontSize: 13 },
  change: { color: C.bg, fontSize: 14, fontWeight: '500' },
  fine: { color: C.bg, opacity: 0.75, fontSize: 11 },
});
