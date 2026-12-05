import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { signIn, signInDemo } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { Body, Card, Field, Ghost, H1, H3, Mono, Notice, Pill, Screen, Small } from '@/ui/components';
import { C } from '@/ui/theme';

export default function SignInScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<'demo' | 'email' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: 'demo' | 'email', action: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen>
      <View style={{ gap: 10, marginTop: 24 }}>
        <Mono>HealthOps</Mono>
        <H1>Sağlığın tek bir sayıda.</H1>
        <Body style={{ color: C.mute }}>
          Kısa bir anketle sağlık skorunu öğren. Öğünlerin, uykun, adımların, suyun, sigara ve alkolle skorun her gün biraz değişir.
        </Body>
      </View>

      {error && <Notice tone="error">{error}</Notice>}

      <Card>
        <H3>Hemen dene</H3>
        <Small>Ece’nin iki haftalık verisiyle dolu bir demo hesabı açar. Hiçbir şey yazman gerekmez.</Small>
        <Pill label="Demo ile dene" onPress={() => run('demo', signInDemo)} loading={busy === 'demo'} disabled={busy !== null} />
        {busy === 'demo' && <Small>İki haftalık geçmiş puanlanıyor, birkaç saniye sürebilir…</Small>}
      </Card>

      <Card>
        <H3>Giriş yap</H3>
        <Field
          label="E-posta"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        <Field label="Şifre" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" />
        <Pill
          label="Giriş yap"
          onPress={() => run('email', () => signIn(email, password))}
          loading={busy === 'email'}
          disabled={busy !== null || !email || !password}
        />
        <Ghost label="Hesap oluştur" onPress={() => router.push('/sign-up')} />
      </Card>

      <Small>Alışkanlık skoru, tanı değildir. Tıbbi tavsiye değildir.</Small>
    </Screen>
  );
}
