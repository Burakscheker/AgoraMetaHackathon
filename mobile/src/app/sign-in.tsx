import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { signIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { Body, Card, Field, Ghost, H1, H3, Mono, Notice, Pill, Screen, Small } from '@/ui/components';
import { C } from '@/ui/theme';

export default function SignInScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ gap: 10, marginTop: 24 }}>
        <Mono>HealthOps</Mono>
        <H1>Your health in one number.</H1>
        <Body style={{ color: C.mute }}>
          Get your health score from a short survey. Your meals, sleep, steps, water, smoking and alcohol move it a little every day.
        </Body>
      </View>

      {error && <Notice tone="error">{error}</Notice>}

      <Card>
        <H3>Sign in</H3>
        <Field
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" />
        <Pill
          label="Sign in"
          onPress={submit}
          loading={busy}
          disabled={busy || !email || !password}
        />
        <Ghost label="Create account" onPress={() => router.push('/sign-up')} />
      </Card>

      <Small>A habit score, not a diagnosis. Not medical advice.</Small>
    </Screen>
  );
}
