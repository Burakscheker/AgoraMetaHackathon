import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { BodyInput, SurveyAnswers, TobaccoInput } from '@/data/types';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { startHealthScore } from '@/services/health';
import { recordActivity } from '@/services/scoring';
import { Card, H3, LabeledSlider, Mono, Notice, Pill, Screen, Segmented, Small } from '@/ui/components';
import { C, S } from '@/ui/theme';

/** Answer 0 is the least healthy, 4 the most; the server turns them into the engine's fractions. */
const QUESTIONS: { key: keyof SurveyAnswers; q: string; options: string[] }[] = [
  { key: 'activity', q: 'Normal bir haftada ne kadar hareketlisin?', options: ['Neredeyse hiç', 'Biraz', 'Orta', 'Sık', 'Her gün'] },
  { key: 'sleep', q: 'Genelde nasıl uyuyorsun?', options: ['Çok kötü', 'Kötü', 'İdare eder', 'İyi', 'Çok iyi'] },
  { key: 'diet', q: 'Beslenmen ne kadar dengeli?', options: ['Hiç değil', 'Nadiren', 'Bazen', 'Çoğunlukla', 'Her zaman'] },
  { key: 'alcohol', q: 'Ne kadar alkol alıyorsun?', options: ['Her gün', 'Haftada çok', 'Haftada az', 'Nadiren', 'Hiç'] },
  { key: 'stress', q: 'Gün içinde ne kadar stresli hissediyorsun?', options: ['Hep', 'Sık', 'Bazen', 'Nadiren', 'Hiç'] },
  { key: 'sugaryDrinks', q: 'Şekerli içecekleri ne sıklıkla içiyorsun?', options: ['Her gün', 'Çoğu gün', 'Haftada', 'Nadiren', 'Hiç'] },
];

type Smoking = 'never' | 'former' | 'current';

/** The sign-up survey behind the starting health score. */
export default function HealthSetupScreen() {
  const router = useRouter();
  const { uid, profile } = useSignedIn();
  const [body, setBody] = useState<BodyInput>({ heightCm: 172, weightKg: 70, age: 22, sex: 'female' });
  const [smoking, setSmoking] = useState<Smoking>('never');
  const [perDay, setPerDay] = useState(5);
  const [yearsSinceQuit, setYearsSinceQuit] = useState(2);
  const [hookahPerWeek, setHookah] = useState(0);
  const [eCigarette, setECig] = useState(false);
  const [passive, setPassive] = useState(false);
  const [survey, setSurvey] = useState<SurveyAnswers>({ activity: 2, sleep: 2, diet: 2, alcohol: 3, stress: 2, sugaryDrinks: 2 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    const tobacco: TobaccoInput = {
      cigarettes: smoking === 'current' ? { kind: 'current', perDay } : smoking === 'former' ? { kind: 'former', yearsSinceQuit } : { kind: 'never' },
      hookahPerWeek,
      eCigarette,
      passive,
    };
    try {
      await startHealthScore(uid, { body, tobacco, survey });
      await recordActivity(uid, { type: 'survey_done' }, profile?.badges ?? []);
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  };

  const yesNo = [
    { value: 0, label: 'Hayır' },
    { value: 1, label: 'Evet' },
  ];

  return (
    <Screen edges={['bottom']}>
      <Small>Yaklaşık iki dakika. Cevapların gizli kalır; sıralamada yalnızca skorun görünür.</Small>
      {error && <Notice tone="error">{error}</Notice>}

      <Card>
        <Mono>Vücut</Mono>
        <Segmented
          options={[
            { value: 'female', label: 'Kadın' },
            { value: 'male', label: 'Erkek' },
          ]}
          value={body.sex}
          onChange={(sex) => setBody((b) => ({ ...b, sex }))}
        />
        <LabeledSlider label="Yaş" value={body.age} min={18} max={80} step={1} format={(v) => `${v}`} onChange={(age) => setBody((b) => ({ ...b, age }))} />
        <LabeledSlider label="Boy" value={body.heightCm} min={140} max={210} step={1} format={(v) => `${v} cm`} onChange={(heightCm) => setBody((b) => ({ ...b, heightCm }))} />
        <LabeledSlider label="Kilo" value={body.weightKg} min={40} max={160} step={1} format={(v) => `${v} kg`} onChange={(weightKg) => setBody((b) => ({ ...b, weightKg }))} />
      </Card>

      <Card>
        <Mono>Tütün</Mono>
        <Segmented
          options={[
            { value: 'never', label: 'Hiç içmedim' },
            { value: 'former', label: 'Bıraktım' },
            { value: 'current', label: 'İçiyorum' },
          ]}
          value={smoking}
          onChange={setSmoking}
        />
        {smoking === 'current' && <LabeledSlider label="Günde sigara" value={perDay} min={1} max={40} step={1} format={(v) => `${v}`} onChange={setPerDay} />}
        {smoking === 'former' && <LabeledSlider label="Bırakalı kaç yıl" value={yearsSinceQuit} min={0} max={30} step={1} format={(v) => `${v} yıl`} onChange={setYearsSinceQuit} />}
        <LabeledSlider label="Haftada nargile" value={hookahPerWeek} min={0} max={14} step={1} format={(v) => `${v}`} onChange={setHookah} />
        <Small style={{ color: C.ink }}>Elektronik sigara</Small>
        <Segmented options={yesNo} value={eCigarette ? 1 : 0} onChange={(v) => setECig(v === 1)} />
        <Small style={{ color: C.ink }}>Evde ya da işte düzenli pasif içicilik</Small>
        <Segmented options={yesNo} value={passive ? 1 : 0} onChange={(v) => setPassive(v === 1)} />
      </Card>

      <Card>
        <Mono>Yaşam tarzı</Mono>
        {QUESTIONS.map((q) => (
          <View key={q.key} style={styles.question}>
            <H3 style={{ fontSize: 16 }}>{q.q}</H3>
            <Segmented
              options={q.options.map((label, i) => ({ value: i, label }))}
              value={survey[q.key]}
              onChange={(v) => setSurvey((s) => ({ ...s, [q.key]: v }))}
            />
          </View>
        ))}
      </Card>

      <Pill label="Skorumu göster" onPress={submit} loading={busy} />
      <Text style={styles.fine}>Alışkanlık skoru, tanı değildir. Tıbbi tavsiye değildir.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  question: { gap: S.sm, borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.md },
  fine: { fontSize: 12, color: C.mute, textAlign: 'center' },
});
