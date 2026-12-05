import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import type { WithId, WorkoutDoc } from '@/data/types';
import { workoutLabel } from '@/data/workouts';
import { n0 } from '@/lib/format';
import { POINTS } from '@/services/scoring';
import { ListCard } from '@/ui/components';
import { C, S, typo } from '@/ui/theme';

import { dayLabel } from './helpers';
import { PointsChip } from './PointsChip';

/** Asks before deleting: a native alert, or the browser's dialog on the web, where Alert does nothing. */
function confirmDelete(title: string, message: string, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Vazgeç', style: 'cancel' },
    { text: 'Sil', style: 'destructive', onPress: onConfirm },
  ]);
}

/** "Son antrenmanlar": kind, day, minutes and kcal, and the points each one earned. A long press offers to delete it. */
export function RecentWorkouts({
  items,
  today,
  onDelete,
}: {
  items: readonly WithId<WorkoutDoc>[];
  today: string;
  onDelete: (workout: WithId<WorkoutDoc>) => void;
}) {
  return (
    <ListCard>
      {items.map((w, i) => {
        const label = workoutLabel(w.type);
        const when = dayLabel(w.date, today);
        const ask = () => confirmDelete('Antrenman silinsin mi?', `${label}, ${when}, ${w.minutes} dk`, () => onDelete(w));
        return (
          <Pressable
            key={w.id}
            onLongPress={ask}
            accessibilityRole="button"
            accessibilityLabel={`${label}, ${when}, ${w.minutes} dakika, ${n0(w.kcal)} kilokalori, ${POINTS.workout_logged} puan`}
            accessibilityHint="Silmek için basılı tut."
            accessibilityActions={[{ name: 'delete', label: 'Sil' }]}
            onAccessibilityAction={(e) => {
              if (e.nativeEvent.actionName === 'delete') ask();
            }}
            style={({ pressed }) => [styles.row, i < items.length - 1 && styles.line, pressed && { opacity: 0.6 }]}>
            <View style={styles.text}>
              <Text style={typo.bodySemibold}>{label}</Text>
              <Text style={styles.meta}>{`${when} · ${w.minutes} dk, ${n0(w.kcal)} kcal`}</Text>
            </View>
            <PointsChip label={`+${POINTS.workout_logged} puan`} />
          </Pressable>
        );
      })}
    </ListCard>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: S.md, minHeight: 56, paddingVertical: S.sm },
  line: { borderBottomWidth: 1, borderBottomColor: C.line },
  text: { flex: 1 },
  meta: { ...typo.small, fontVariant: ['tabular-nums'] },
});
