import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useLabUpload } from '@/features/you/useLabUpload';
import { fromIso, fullDate } from '@/lib/dates';
import { signed } from '@/lib/format';
import { LAB_POINTS, LAB_STATUS_LABEL, lastLab } from '@/services/labs';
import type { LabStatus } from '@/services/labs';
import { BackLink, Button, EmptyState, H2, ListCard, ListRow, Notice, Screen, Small, Tag } from '@/ui/components';
import { C, num, S, typo } from '@/ui/theme';

/** The design's status chips: outlined when normal, yellow when borderline, black at risk. */
const STATUS_TONE: Record<LabStatus, 'outline' | 'yellow' | 'ink'> = { normal: 'outline', borderline: 'yellow', risk: 'ink' };

export default function LabScreen() {
  const router = useRouter();
  const [result, setResult] = useState(lastLab);
  const lab = useLabUpload(setResult);

  if (!result) {
    return (
      <Screen gap={S.md} contentStyle={{ paddingTop: S.md }}>
        <BackLink label="Bugün" />
        <H2>Tahlil sonucun</H2>
        <EmptyState
          title="Henüz tahlil yok"
          body={`Kan tahlilinin PDF'ini yükle. Tahlil okuma henüz bağlı değil: şimdilik örnek bir sonuç görürsün. Bağlandığında bir tahlil ${LAB_POINTS.max} puana kadar kazandıracak.`}
          action={<Button label="PDF yükle" variant="outline" size="md" icon="file" onPress={lab.upload} loading={lab.busy} accessibilityLabel="Kan tahlili PDF'ini yükle" />}
        />
        {lab.error ? <Notice tone="error">{lab.error}</Notice> : null}
      </Screen>
    );
  }

  const { points } = result;
  const meta = [fullDate(fromIso(result.date)), result.fasting ? 'aç karnına' : null, `${result.validDays} gün geçerli`].filter(Boolean).join(' · ');

  return (
    <Screen gap={S.md} contentStyle={{ paddingTop: S.md, flexGrow: 1 }}>
      <BackLink label="Bugün" />
      {result.sample ? (
        <Notice>{`Örnek sonuç. Tahlil okuma henüz bağlı değil: ${result.fileName ?? 'dosyan'} okunmadı ve skorun değişmedi.`}</Notice>
      ) : null}

      <View style={styles.block}>
        <H2>Tahlil sonucun</H2>
        <Text style={typo.small}>{meta}</Text>
      </View>

      <View style={styles.block}>
        <View style={styles.totalRow}>
          <Text style={styles.total}>+{points.total}</Text>
          <Text style={[typo.body, { color: C.mute }]}>
            / {points.max} puan{result.sample ? ' kazandırırdı' : ''}
          </Text>
        </View>
        <Text style={[typo.small, styles.tabular]}>
          Yükleme {points.upload} · Değerler {points.values} · İyileşme {points.improvement}
          {result.firstTest ? ' (ilk tahlil)' : ''}
        </Text>
      </View>

      <ListCard>
        {result.values.map((v, i) => (
          <ListRow
            key={v.id}
            minHeight={52}
            // 7 + 20 + 2 + 16 + 7: the design's 52px row with ListRow's 2px gap under the title.
            style={{ paddingVertical: 7 }}
            last={i === result.values.length - 1}
            title={v.label}
            subtitle={<Text style={[typo.small, styles.tabular, { lineHeight: 16 }]}>{v.display}</Text>}
            right={
              <>
                {/* Tag aligns itself to the top; the wrapper keeps it centred in the row. */}
                <View>
                  <Tag label={LAB_STATUS_LABEL[v.status]} tone={STATUS_TONE[v.status]} />
                </View>
                <Text style={[typo.bodySemibold, styles.tabular, styles.points]}>{signed(v.points)}</Text>
              </>
            }
          />
        ))}
      </ListCard>

      {result.tip ? (
        <Notice tone="tip" title={result.tip.title}>
          {result.tip.body}
        </Notice>
      ) : null}
      <Small>Tıbbi tavsiye değildir. Sonuçlarını doktorunla konuş.</Small>

      <View style={styles.grow} />
      <Button label="Bugün'e dön" onPress={() => (router.canGoBack() ? router.back() : router.replace('/you'))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: 4 },
  totalRow: { flexDirection: 'row', alignItems: 'baseline', gap: S.sm },
  total: { ...num(48, 'extrabold'), lineHeight: 48, letterSpacing: -1.5 },
  tabular: { fontVariant: ['tabular-nums'] },
  points: { width: 28, textAlign: 'right' },
  grow: { flexGrow: 1 },
});
