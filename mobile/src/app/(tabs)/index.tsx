import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Composer } from '@/features/chat/Composer';
import { useSignedIn } from '@/lib/auth';
import { n0 } from '@/lib/format';
import { H1, Screen } from '@/ui/components';
import { C, num, typo } from '@/ui/theme';

const ASK_WHY = 'Why did my score drop this week?';
const ASK_NEXT = 'What would help most today?';

/** Home: one question and five ways in. Questions and meals open the chat; the photo and the daily log have their own screens. */
export default function HomeScreen() {
  const router = useRouter();
  const { profile } = useSignedIn();
  const [text, setText] = useState('');
  // Live from the profile: closing the day in the chat moves it here too.
  const score = profile?.healthScore;

  const ask = (q: string) => router.push({ pathname: '/chat', params: { q } });

  const send = () => {
    const q = text.trim();
    if (!q) return;
    ask(q);
    setText('');
  };

  const rows = [
    { label: ASK_WHY, onPress: () => ask(ASK_WHY) },
    { label: ASK_NEXT, onPress: () => ask(ASK_NEXT) },
    { label: 'Where is my score headed if I keep this up?', onPress: () => router.push('/future') },
    { label: 'Log what I ate', onPress: () => router.push({ pathname: '/chat', params: { intent: 'log' } }) },
    { label: 'Take a meal photo', onPress: () => router.push('/camera') },
    { label: 'Enter my sleep, water and steps', onPress: () => router.push('/log') },
  ];

  return (
    <Screen gap={0} contentStyle={styles.content} footer={<Composer value={text} onChangeText={setText} onSend={send} placeholder="Ask something" />}>
      {/* Top left, outside the centered block, so it stays put however tall the rest is. */}
      <View style={styles.top}>
        {score !== undefined ? (
          <Pressable
            onPress={() => router.push('/you')}
            accessibilityRole="button"
            accessibilityLabel={`Your health score is ${n0(score)} / 1000. Tap for details.`}
            style={({ pressed }) => [styles.score, pressed && { opacity: 0.6 }]}>
            <Text style={num(32, 'extrabold')}>{n0(score)}</Text>
            <Text style={styles.scoreUnit}>/ 1000</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.center}>
        <H1>What shall we talk about today?</H1>
        <View style={styles.list}>
          {rows.map((row) => (
            <Pressable
              key={row.label}
              onPress={row.onPress}
              accessibilityRole="button"
              accessibilityLabel={row.label}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
              <Text style={[styles.rowText, { flexShrink: 1 }]}>{row.label}</Text>
              <Text style={[styles.rowText, { color: C.mute }]} accessibilityElementsHidden importantForAccessibility="no">
                ›
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingTop: 12, paddingBottom: 20 },
  top: { minHeight: 44, flexDirection: 'row' },
  score: { flexDirection: 'row', alignItems: 'baseline', gap: 6, minHeight: 44 },
  scoreUnit: { ...typo.small, color: C.mute },
  center: { flexGrow: 1, justifyContent: 'center', gap: 24, paddingTop: 8 },
  list: { borderTopWidth: 1, borderTopColor: C.line },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  rowText: { ...typo.body, lineHeight: 22 },
});
