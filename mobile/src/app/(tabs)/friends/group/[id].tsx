import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, StyleSheet, Text, View } from 'react-native';

import { findGroup, leaveGroup, watchMyGroupIds } from '@/data/groups';
import { useLive } from '@/data/useLive';
import { GroupQrModal } from '@/features/friends/GroupQr';
import { ChangePill, Initials, Loading } from '@/features/friends/parts';
import { RankList } from '@/features/friends/RankList';
import { myStanding } from '@/features/friends/standing';
import { countOf } from '@/features/friends/text';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { n0 } from '@/lib/format';
import { BackLink, Button, Card, EmptyState, H2, Notice, ProgressBar, Screen, Section, Small, Tag } from '@/ui/components';
import { C, num, S, typo } from '@/ui/theme';

/** A corporate group you joined: its average, this week's goal and the ranking with you in it. */
export default function GroupScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { uid, profile } = useSignedIn();
  const mine = useLive(uid, watchMyGroupIds(uid), [] as string[]);
  const [qrOpen, setQrOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const group = findGroup(typeof params.id === 'string' ? params.id : '');
  // While leaving, the membership disappears before the screen closes: keep showing the group.
  const member = group !== undefined && (mine.data.includes(group.id) || leaving);
  const standing = group ? myStanding(group, profile) : null;

  if (mine.loading || mine.error || !group || !member || !standing) {
    return (
      <Screen contentStyle={{ paddingTop: S.md }}>
        <BackLink label="Friends" />
        {mine.error ? (
          <Notice tone="error">{friendlyError(mine.error)}</Notice>
        ) : mine.loading || (member && !standing) ? (
          <Loading />
        ) : (
          <EmptyState
            title={group ? 'Bu grubun üyesi değilsin' : 'Grup bulunamadı'}
            body="Gruplara kurumların verdiği QR kod ya da davet koduyla katılırsın."
            action={<Button label="Gruba katıl" size="md" onPress={() => router.push('/friends/join')} />}
          />
        )}
      </Screen>
    );
  }

  const { goal } = group;

  const leave = async () => {
    setLeaving(true);
    setError(null);
    try {
      await leaveGroup(uid, group.id);
      if (router.canGoBack()) router.back();
      else router.replace('/friends');
    } catch (e) {
      setLeaving(false);
      setError(e);
    }
  };

  const confirmLeave = () => {
    const message = `${group.name} grubunun sıralamasından çıkarsın. Aynı kodla yeniden katılabilirsin.`;
    // Alert has no buttons on the web.
    if (Platform.OS === 'web') {
      if (globalThis.confirm(`Gruptan ayrıl? ${message}`)) void leave();
      return;
    }
    Alert.alert('Gruptan ayrıl', message, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Ayrıl', style: 'destructive', onPress: () => void leave() },
    ]);
  };

  return (
    <>
      <Screen contentStyle={{ paddingTop: S.md }}>
        <BackLink label="Friends" />
        <View style={styles.header}>
          <Initials text={group.initials} large />
          <View style={styles.who}>
            <View style={styles.nameRow}>
              <H2 style={{ flexShrink: 1 }}>{group.name}</H2>
              <View>
                <Tag label="Örnek" />
              </View>
            </View>
            <Small>{`${group.org} · ${n0(group.size)} kişi${standing.leader ? ' · lider sensin' : ''}`}</Small>
          </View>
        </View>

        <View style={{ gap: 4 }}>
          <View style={styles.averageRow} accessible accessibilityLabel={`Grup ortalaması ${standing.average}`}>
            <Text style={styles.average}>{standing.average}</Text>
            <Text style={[typo.body, { color: C.mute }]}>grup ortalaması</Text>
          </View>
          <ChangePill delta={standing.weekChange} since="week" />
        </View>

        <Card style={{ gap: S.sm }}>
          <View style={styles.goalHead}>
            <Text style={typo.section} accessibilityRole="header">
              Bu haftanın hedefi
            </Text>
            <Small>{goal.daysLeft} gün kaldı</Small>
          </View>
          <Text style={typo.bodySemibold}>{goal.title}</Text>
          <ProgressBar value={goal.done / goal.total} />
          <Text style={[typo.small, styles.tabular]}>{`${n0(goal.total)} kayıttan ${countOf(goal.done)} girildi`}</Text>
        </Card>

        <Section title="Grup sıralaması">
          <RankList items={standing.rows.map((r) => ({ id: r.me ? 'me' : r.name, rank: r.rank, name: r.name, me: r.me, score: r.score, delta: r.delta }))} />
          {group.spread ? <Small>{`${n0(group.size)} kişiden ilk ${group.members.length} kişi ve senin yerin gösteriliyor.`}</Small> : null}
        </Section>

        <Button label="Grubun QR kodunu göster" variant="outline" onPress={() => setQrOpen(true)} style={{ height: 48 }} />
        {error ? <Notice tone="error">{friendlyError(error)}</Notice> : null}
        <Button label="Gruptan ayrıl" variant="quiet" onPress={confirmLeave} loading={leaving} />
      </Screen>
      <GroupQrModal group={group} visible={qrOpen} onClose={() => setQrOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: S.md },
  who: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm },
  averageRow: { flexDirection: 'row', alignItems: 'baseline', gap: S.sm },
  average: { ...num(48, 'extrabold'), lineHeight: 48, letterSpacing: -1.5 },
  goalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  tabular: { fontVariant: ['tabular-nums'] },
});
