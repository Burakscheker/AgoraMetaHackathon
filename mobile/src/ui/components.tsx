import Slider from '@react-native-community/slider';
import { SymbolView } from 'expo-symbols';
import type { SymbolViewProps } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ColorValue, StyleProp, TextInputProps, TextStyle, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { C, MAX_WIDTH, MONO, S } from './theme';

/** Page wrapper: safe area, scrolling, centered column on wide screens. */
export function Screen({ children, scroll = true, edges = ['top'] }: { children: ReactNode; scroll?: boolean; edges?: ('top' | 'bottom')[] }) {
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      {scroll ? (
        <ScrollView contentContainerStyle={styles.column} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.column, { flex: 1 }]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

type TextProps = { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number };

export const H1 = ({ children, style }: TextProps) => <Text style={[styles.h1, style]}>{children}</Text>;
export const H2 = ({ children, style }: TextProps) => <Text style={[styles.h2, style]}>{children}</Text>;
export const H3 = ({ children, style }: TextProps) => <Text style={[styles.h3, style]}>{children}</Text>;
export const Body = ({ children, style, numberOfLines }: TextProps) => (
  <Text style={[styles.body, style]} numberOfLines={numberOfLines}>
    {children}
  </Text>
);
export const Small = ({ children, style, numberOfLines }: TextProps) => (
  <Text style={[styles.small, style]} numberOfLines={numberOfLines}>
    {children}
  </Text>
);
/** Uppercase mono label in the accent color, as the demo's step numbers and agent names. */
export const Mono = ({ children, style }: TextProps) => <Text style={[styles.mono, style]}>{children}</Text>;

/** "01  Your data" */
export function Step({ n, title }: { n: string; title: string }) {
  return (
    <View style={styles.step}>
      <Mono>{n}</Mono>
      <H3>{title}</H3>
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Row({ children, style, gap = S.sm }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) {
  return <View style={[styles.row, { gap }, style]}>{children}</View>;
}

/** Primary button: black pill. */
export function Pill({ label, onPress, disabled, loading, style }: { label: string; onPress: () => void; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={({ pressed }) => [styles.pill, (pressed || disabled) && { opacity: 0.6 }, style]}>
      {loading ? <ActivityIndicator color={C.bg} /> : <Text style={styles.pillText}>{label}</Text>}
    </Pressable>
  );
}

/** Secondary button: outlined; `active` fills it, like the demo's pressed segment. */
export function Ghost({ label, onPress, active, disabled, small }: { label: string; onPress: () => void; active?: boolean; disabled?: boolean; small?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      style={({ pressed }) => [styles.ghost, small && styles.ghostSmall, active && styles.ghostActive, (pressed || disabled) && { opacity: 0.6 }]}>
      <Text style={[styles.ghostText, active && { color: C.bg }]}>{label}</Text>
    </Pressable>
  );
}

export function Segmented<T extends string | number>({ options, value, onChange }: { options: readonly { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <Row style={{ flexWrap: 'wrap' }} gap={6}>
      {options.map((o) => (
        <Ghost key={String(o.value)} small label={o.label} active={o.value === value} onPress={() => onChange(o.value)} />
      ))}
    </Row>
  );
}

/** Big number with a caption, as the demo's result tiles. */
export function Stat({ value, label, accent, style }: { value: string; label: string; accent?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.stat, style]}>
      <Text style={[styles.statValue, accent && { color: C.acc }]}>{value}</Text>
      <Small>{label}</Small>
    </View>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: S.xs }}>
      <Small>{label}</Small>
      <TextInput placeholderTextColor={C.faint} {...props} style={[styles.input, props.multiline && { minHeight: 96, textAlignVertical: 'top' }, props.style]} />
    </View>
  );
}

/** Labeled slider. Heavy screens pass `onCommit` so they only recompute when the finger lifts. */
export function LabeledSlider({
  label,
  hint,
  value,
  min,
  max,
  step,
  format,
  onChange,
  onCommit,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange?: (v: number) => void;
  onCommit?: (v: number) => void;
}) {
  // The label follows the finger while dragging; a new `value` from outside resets it.
  const [shown, setShown] = useState(value);
  const [synced, setSynced] = useState(value);
  if (synced !== value) {
    setSynced(value);
    setShown(value);
  }
  return (
    <View style={{ gap: 2 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Small style={{ color: C.ink }}>
          {label}
          {hint ? <Text style={{ color: C.mute }}>{'  ' + hint}</Text> : null}
        </Small>
        <Text style={styles.sliderValue}>{format(shown)}</Text>
      </Row>
      <Slider
        value={value}
        minimumValue={min}
        maximumValue={max}
        step={step}
        minimumTrackTintColor={C.acc}
        maximumTrackTintColor={C.line}
        thumbTintColor={C.acc}
        onValueChange={(v) => {
          setShown(v);
          onChange?.(v);
        }}
        onSlidingComplete={(v) => onCommit?.(v)}
      />
    </View>
  );
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'error' }) {
  return (
    <View style={[styles.notice, tone === 'error' && { borderColor: C.acc, backgroundColor: '#fbf2f3' }]}>
      <Small style={{ color: tone === 'error' ? C.acc : C.ink }}>{children}</Small>
    </View>
  );
}

export function Avatar({ letter, size = 36, tone = 'ink' }: { letter: string; size?: number; tone?: 'ink' | 'acc' }) {
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: tone === 'acc' ? C.acc : C.ink }]}>
      <Text style={{ color: C.bg, fontSize: size * 0.45, fontWeight: '500' }}>{letter}</Text>
    </View>
  );
}

export function Icon({ name, color = C.ink, size = 22 }: { name: SymbolViewProps['name']; color?: ColorValue; size?: number }) {
  return <SymbolView name={name} tintColor={color} size={size} />;
}

/** Five-cell meter, as the Future me card's sleep level. */
export function Meter({ filled, color = C.acc }: { filled: number; color?: string }) {
  return (
    <Row gap={4}>
      {[1, 2, 3, 4, 5].map((i) => (
        <View key={i} style={{ width: 22, height: 6, borderRadius: 3, backgroundColor: i <= filled ? color : C.line }} />
      ))}
    </Row>
  );
}

/** A short-lived message at the bottom of the screen (badges earned, saved, copied). */
export function useFlash(): [ReactNode, (message: string) => void] {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const flash = (m: string) => {
    setMessage(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 2600);
  };
  const node = message ? (
    <View pointerEvents="none" style={styles.flashWrap}>
      <Text style={styles.flash}>{message}</Text>
    </View>
  ) : null;
  return [node, flash];
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  column: { padding: S.lg, paddingBottom: S.xxl * 2, gap: S.lg, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  h1: { fontSize: 34, lineHeight: 38, color: C.ink, letterSpacing: -1, fontWeight: '400' },
  h2: { fontSize: 26, lineHeight: 30, color: C.ink, letterSpacing: -0.6, fontWeight: '400' },
  h3: { fontSize: 19, lineHeight: 24, color: C.ink, letterSpacing: -0.3, fontWeight: '400' },
  body: { fontSize: 16, lineHeight: 24, color: C.ink },
  small: { fontSize: 14, lineHeight: 20, color: C.mute },
  mono: { fontFamily: MONO, fontSize: 11, letterSpacing: 1.2, color: C.acc, textTransform: 'uppercase', fontWeight: '500' },
  step: { flexDirection: 'row', alignItems: 'baseline', gap: S.md },
  card: { borderWidth: 1, borderColor: C.line, borderRadius: 6, padding: S.lg, gap: S.md, backgroundColor: C.bg },
  row: { flexDirection: 'row', alignItems: 'center' },
  pill: { minHeight: 46, paddingHorizontal: S.xl, borderRadius: 999, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  pillText: { color: C.bg, fontSize: 16, fontWeight: '500' },
  ghost: { minHeight: 40, paddingHorizontal: S.lg, borderRadius: 999, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  ghostSmall: { minHeight: 34, paddingHorizontal: S.md },
  ghostActive: { backgroundColor: C.ink, borderColor: C.ink },
  ghostText: { fontSize: 14, color: C.ink },
  stat: { gap: 2, minWidth: 130, flexGrow: 1, flexBasis: 0 },
  statValue: { fontSize: 24, lineHeight: 28, color: C.ink, letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  input: { borderWidth: 1, borderColor: C.line, borderRadius: 6, paddingHorizontal: S.md, paddingVertical: 10, fontSize: 16, color: C.ink },
  sliderValue: { fontFamily: MONO, fontSize: 13, color: C.ink },
  notice: { borderWidth: 1, borderColor: C.line, backgroundColor: C.soft, borderRadius: 6, padding: S.md },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  flashWrap: { position: 'absolute', left: 0, right: 0, bottom: 24, alignItems: 'center' },
  flash: { backgroundColor: C.ink, color: C.bg, paddingHorizontal: S.lg, paddingVertical: 10, borderRadius: 999, overflow: 'hidden', fontSize: 14 },
});
