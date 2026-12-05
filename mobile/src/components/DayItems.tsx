import { StyleSheet, Text, View } from 'react-native';

import { Row, Small } from '@/ui/components';
import { C, S } from '@/ui/theme';

export const ITEM_LABELS: Record<string, string> = {
  nutrition: 'Beslenme',
  activity: 'Aktivite',
  tobacco: 'Sigara',
  sleep: 'Uyku',
  water: 'Su',
  alcohol: 'Alkol',
};

const ORDER = ['nutrition', 'activity', 'sleep', 'water', 'tobacco', 'alcohol'];

/** One closed day, item by item: how much of each part's points it earned. */
export function DayItems({ items }: { items: Record<string, number | null> }) {
  return (
    <View style={{ gap: S.sm }}>
      {ORDER.filter((k) => k in items).map((k) => {
        const v = items[k];
        return (
          <Row key={k} gap={S.sm}>
            <Text style={styles.name}>{ITEM_LABELS[k]}</Text>
            <View style={styles.track}>{v !== null && <View style={[styles.fill, { width: `${Math.max(2, Math.round(v * 100))}%` }]} />}</View>
            <Small style={styles.value}>{v === null ? 'girilmedi' : `%${Math.round(v * 100)}`}</Small>
          </Row>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  name: { width: 76, fontSize: 14, color: C.ink },
  track: { flex: 1, height: 8, backgroundColor: C.soft, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: C.acc, borderRadius: 4 },
  value: { width: 72, textAlign: 'right' },
});
