import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { C, F, typo } from '@/ui/theme';

/** A form field's 13px semibold label over its control, as the design's "Type", "Duration" and "Intensity". */
export function FormGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 6 },
  label: { ...typo.small, fontFamily: F.semibold, color: C.ink },
});
