import { useState } from 'react';

import { signUp } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { Card, Field, Notice, Pill, Screen, Small } from '@/ui/components';

export default function SignUpScreen() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await signUp(name, email, password);
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  };

  return (
    <Screen edges={[]}>
      {error && <Notice tone="error">{error}</Notice>}
      <Card>
        <Field label="Paylaşımlarında görünecek ad" value={name} onChangeText={setName} autoComplete="name" textContentType="name" />
        <Field
          label="E-posta"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
        />
        <Field label="Şifre (en az 6 karakter)" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
        <Pill label="Hesap oluştur" onPress={submit} loading={busy} disabled={!name.trim() || !email || password.length < 6} />
      </Card>
      <Small>Gecelerin, öğünlerin ve anket cevapların sadece sana görünür. Adın, skorun ve paylaşımların diğer kullanıcılara görünür.</Small>
    </Screen>
  );
}
