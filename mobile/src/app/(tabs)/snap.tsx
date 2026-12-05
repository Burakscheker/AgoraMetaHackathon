import { useState } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';

import { saveMeal, watchTodayMeals } from '@/data/meals';
import { useLive } from '@/data/useLive';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { ai, aiMode } from '@/services/ai';
import type { MealEstimate } from '@/services/ai';
import { pickImage } from '@/services/media';
import type { PickedImage } from '@/services/media';
import { recordActivity } from '@/services/scoring';
import { Card, Ghost, H1, H3, Mono, Notice, Pill, Row, Screen, Small, useFlash } from '@/ui/components';
import { C, S } from '@/ui/theme';

/** Photo of a meal or drink → calories. The estimate comes from services/ai.ts (mock until connected). */
export default function SnapScreen() {
  const { uid, profile } = useSignedIn();
  const meals = useLive(uid, watchTodayMeals(uid), []);
  const [photo, setPhoto] = useState<PickedImage | null>(null);
  const [estimate, setEstimate] = useState<MealEstimate | null>(null);
  const [busy, setBusy] = useState<'pick' | 'estimate' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [flashNode, flash] = useFlash();

  const pick = async (source: 'camera' | 'library') => {
    setError(null);
    setBusy('pick');
    try {
      const image = await pickImage(source);
      if (!image) return;
      setPhoto(image);
      setEstimate(null);
      setBusy('estimate');
      setEstimate(await ai.estimateMeal({ base64: image.base64, mimeType: 'image/jpeg' }));
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const save = async () => {
    if (!estimate) return;
    setBusy('save');
    setError(null);
    try {
      await saveMeal(uid, {
        photo: photo?.uri ?? null,
        items: estimate.items,
        totalKcal: estimate.totalKcal,
        source: estimate.model === 'mock' ? 'mock' : 'ai',
        model: estimate.model,
        totals: estimate.totals ?? null,
      });
      const fresh = await recordActivity(uid, { type: 'meal_logged', meta: { kcal: estimate.totalKcal } }, profile?.badges ?? []);
      flash(fresh.length ? 'Badge earned: ' + fresh.join(', ') : 'Saved to today');
      setPhoto(null);
      setEstimate(null);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setBusy(null);
    }
  };

  const todayKcal = meals.data.reduce((s, m) => s + m.totalKcal, 0);

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <View style={{ gap: 6 }}>
          <Mono>Snap</Mono>
          <H1>What’s on the plate?</H1>
          <Small>
            {aiMode === 'mock'
              ? 'Take a photo of a meal or a drink. Until the photo model is connected, the numbers are a fixed demo estimate.'
              : 'Take a photo of a meal or a drink and get its calories and macros.'}
          </Small>
        </View>

        <Row style={{ flexWrap: 'wrap' }}>
          <Pill label="Take a photo" onPress={() => pick('camera')} disabled={busy !== null} />
          <Ghost label="Choose from library" onPress={() => pick('library')} disabled={busy !== null} />
        </Row>

        {error && <Notice tone="error">{error}</Notice>}

        {photo && (
          <Card>
            <Image source={{ uri: photo.uri }} style={styles.photo} resizeMode="cover" />
            {busy === 'estimate' && (
              <Row>
                <ActivityIndicator color={C.acc} />
                <Small>Estimating…</Small>
              </Row>
            )}
            {estimate && (
              <View style={{ gap: S.sm }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <H3>{estimate.totalKcal} kcal</H3>
                  <Mono>{estimate.confidence} confidence</Mono>
                </Row>
                {estimate.items.map((item) => (
                  <Row key={item.name} style={styles.item}>
                    <Text style={styles.itemName}>{item.name}</Text>
                    <Small>
                      P {item.protein} · C {item.carbs} · F {item.fat} g
                    </Small>
                    <Text style={styles.itemKcal}>{item.kcal}</Text>
                  </Row>
                ))}
                {estimate.note && <Small>{estimate.note}</Small>}
                {estimate.items.length > 0 && <Pill label="Save to today" onPress={save} loading={busy === 'save'} />}
              </View>
            )}
          </Card>
        )}

        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <H3>Today</H3>
            <Text style={styles.total}>{todayKcal} kcal</Text>
          </Row>
          {meals.error && <Notice tone="error">{friendlyError(meals.error)}</Notice>}
          {meals.data.length === 0 && !meals.loading && <Small>No meals yet today.</Small>}
          {meals.data.map((m) => (
            <Row key={m.id} gap={S.md}>
              {m.photo ? <Image source={{ uri: m.photo }} style={styles.thumb} /> : <View style={[styles.thumb, { backgroundColor: C.soft }]} />}
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName} numberOfLines={1}>
                  {m.items.map((i) => i.name).join(', ')}
                </Text>
                <Small>
                  {m.createdAt?.toDate().toTimeString().slice(0, 5)} · {m.source === 'mock' ? 'demo estimate' : m.source}
                </Small>
              </View>
              <Text style={styles.itemKcal}>{m.totalKcal}</Text>
            </Row>
          ))}
        </Card>
      </Screen>
      {flashNode}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 6, backgroundColor: C.soft },
  item: { justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: C.line, paddingTop: S.sm, gap: S.sm },
  itemName: { flex: 1, fontSize: 15, color: C.ink },
  itemKcal: { minWidth: 48, textAlign: 'right', fontSize: 15, color: C.ink, fontVariant: ['tabular-nums'] },
  total: { fontSize: 19, color: C.acc, fontVariant: ['tabular-nums'] },
  thumb: { width: 44, height: 44, borderRadius: 6 },
});
