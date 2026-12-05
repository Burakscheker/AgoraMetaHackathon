import { StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { C, F, typo } from '@/ui/theme';

/** The design's rounded points label: yellow for points earned, gray (`quiet`) for a plain note. `small` is 13px. */
export function PointsChip({ label, small, quiet, style }: { label: string; small?: boolean; quiet?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.chip, { backgroundColor: quiet ? C.soft : C.yellow }, style]}>
      <Text style={[small ? styles.small : typo.bodySemibold, styles.digits]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: 10, paddingVertical: 2, borderRadius: 12 },
  small: { ...typo.small, fontFamily: F.semibold, color: C.ink },
  digits: { fontVariant: ['tabular-nums'] },
});
