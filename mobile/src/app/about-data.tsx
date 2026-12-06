import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { markPrivacyNoticeRead, PRIVACY_NOTICE_VERSION } from '@/data/profile';
import { signOutUser, useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { Button, H2, Notice, Screen } from '@/ui/components';
import { Glyph } from '@/ui/icons';
import { C, S, typo } from '@/ui/theme';

/**
 * About your data (layer 1 of the privacy notice). Information only, so the person confirms they have
 * read and understood it; there is no "I agree" here.
 */
export default function AboutDataScreen() {
  const router = useRouter();
  const { uid, profile } = useSignedIn();
  const [read, setRead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (profile?.privacyNoticeRead?.version === PRIVACY_NOTICE_VERSION && !busy) return <Redirect href="/" />;

  const next = async () => {
    setBusy(true);
    setError(null);
    try {
      await markPrivacyNoticeRead(uid);
      router.replace('/');
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  };
  const notice = () => router.push('/privacy-notice');

  return (
    <Screen contentStyle={{ paddingTop: S.lg, flexGrow: 1 }}>
      <View style={{ gap: 4 }}>
        <Text style={typo.small}>Before you start</Text>
        <H2>About your data</H2>
      </View>

      <View style={styles.text}>
        <Text style={typo.body}>
          HealthOps uses your name or nickname, email, age, sex (if you choose to share it), your step, water and workout-time logs and your visibility settings to run
          your account, set standard daily targets and offer friends and group features. This is needed to provide the service.
        </Text>
        <Text style={typo.body}>
          If you give your consent, we also use your health data (height, weight, smoking, activity, sleep, resting heart rate, meal and calorie log) to
          personalise your targets, track your calories and calculate your health score; and we send your meal photos and chat messages to our AI service provider
          abroad, in real time, for calorie estimates and answers. Photos are stripped of location and device data and your identity is not sent. We don’t keep the
          original photo or your chat history.
        </Text>
        <Text style={typo.body}>
          Your data is stored on our cloud servers abroad. We don’t share it with your employer or with advertisers, and your score is shown to friends only if you allow
          it.
        </Text>
        <Text style={typo.body}>
          For details and your rights under the Turkish Personal Data Protection Law (KVKK), see the{' '}
          <Text style={styles.link} onPress={notice} accessibilityRole="link">
            Privacy Notice
          </Text>
          .
        </Text>
      </View>

      <Pressable
        onPress={() => setRead((r) => !r)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: read }}
        style={({ pressed }) => [styles.check, read && styles.checkOn, pressed && { opacity: 0.7 }]}>
        <View style={[styles.box, read && styles.boxOn]}>{read ? <Glyph name="check" size={14} strokeWidth={3} color={C.white} /> : null}</View>
        <Text style={[typo.bodyMedium, { flex: 1 }]}>I have read and understood the Privacy Notice.</Text>
      </Pressable>

      {error ? <Notice tone="error">{error}</Notice> : null}
      <View style={{ flexGrow: 1 }} />
      <Button label="Continue" onPress={() => void next()} disabled={!read} loading={busy} />
      <Pressable onPress={() => void signOutUser()} accessibilityRole="button" hitSlop={8} style={{ alignSelf: 'center' }}>
        <Text style={[typo.small, { textDecorationLine: 'underline' }]}>Sign out</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  text: { gap: S.md },
  link: { textDecorationLine: 'underline', fontWeight: '600', color: C.ink },
  check: { flexDirection: 'row', alignItems: 'center', gap: S.md, padding: S.md, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  checkOn: { borderColor: C.ink },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: C.faint, alignItems: 'center', justifyContent: 'center' },
  boxOn: { backgroundColor: C.ink, borderColor: C.ink },
});
