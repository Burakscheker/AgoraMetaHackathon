import { useRouter } from 'expo-router';
import { useState } from 'react';

import { isoDate, logNight, streak, watchNights } from '@/data/nights';
import type { NightInput } from '@/data/nights';
import { useLive } from '@/data/useLive';
import { dur, hm } from '@/lib/format';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { recordActivity } from '@/services/scoring';
import { Card, LabeledSlider, Notice, Pill, Screen, Segmented, Small } from '@/ui/components';

const eveningsAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return isoDate(d);
};

type Values = Omit<NightInput, 'date'>;

const FIELDS: { key: keyof Values; label: string; min: number; max: number; step: number; format: (v: number) => string }[] = [
  { key: 'lastCaffeine', label: 'Son kafein', min: 8, max: 22, step: 0.25, format: hm },
  { key: 'screenOff', label: 'Ekranlar kapandı', min: 20, max: 27, step: 0.25, format: hm },
  { key: 'bedtime', label: 'Yatış', min: 21, max: 28, step: 0.25, format: hm },
  { key: 'sleepHours', label: 'Uyku', min: 3, max: 11, step: 0.25, format: dur },
  { key: 'focusHours', label: 'Ertesi gün odaklı saat', min: 0, max: 8, step: 0.5, format: (v) => v + ' sa' },
  { key: 'energy', label: 'Ertesi gün enerji', min: 0, max: 100, step: 5, format: (v) => v + '/100' },
];

/** A short sleep log; last night's sleep goes into the day score. */
export default function LogNightScreen() {
  const router = useRouter();
  const { uid, profile } = useSignedIn();
  const nights = useLive(uid, watchNights(uid), []);
  const [date, setDate] = useState(eveningsAgo(1));
  const [values, setValues] = useState<Values>({ lastCaffeine: 15, screenOff: 23.5, bedtime: 24, sleepHours: 7, focusHours: 3, energy: 60 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await logNight(uid, { date, ...values });
      const dates = [...nights.data.map((n) => n.date), date];
      await recordActivity(uid, { type: 'night_logged', meta: { streak: streak(dates) } }, profile?.badges ?? []);
      router.back();
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  };

  return (
    <Screen edges={['bottom']}>
      {error && <Notice tone="error">{error}</Notice>}
      <Small>Hangi gece?</Small>
      <Segmented
        options={[
          { value: eveningsAgo(1), label: 'Dün gece' },
          { value: eveningsAgo(2), label: '2 gece önce' },
          { value: eveningsAgo(3), label: '3 gece önce' },
        ]}
        value={date}
        onChange={setDate}
      />
      <Card>
        {FIELDS.map((f) => (
          <LabeledSlider
            key={f.key}
            label={f.label}
            value={values[f.key]}
            min={f.min}
            max={f.max}
            step={f.step}
            format={f.format}
            onChange={(v) => setValues((s) => ({ ...s, [f.key]: v }))}
          />
        ))}
      </Card>
      <Small>Saat kaydırıcıları gece yarısını geçer: 00:30, 23:59’un sağında.</Small>
      <Pill label="Geceyi kaydet" onPress={save} loading={busy} />
    </Screen>
  );
}
