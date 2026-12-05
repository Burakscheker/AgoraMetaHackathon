import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { addFriend, removeFriend } from '@/data/friends';
import { useFriendsRanking } from '@/data/useRanking';
import { BadgePills, ChangePill, CheerButton, Loading, Note, PersonAvatar } from '@/features/friends/parts';
import { shareOrCopy } from '@/features/friends/share';
import { cheerPerson, countOf, genitive } from '@/features/friends/text';
import { usePerson } from '@/features/friends/usePerson';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { firstName } from '@/lib/format';
import { BADGES, STREAK_GOAL } from '@/services/scoring';
import { BackLink, Button, EmptyState, H2, Notice, ProgressBar, Row, Screen, Segments, Small, Tag, Tile, useFlash } from '@/ui/components';
import { C, num, S, typo } from '@/ui/theme';

/** A friend's page: score, change, streak and badges. Sleep, meals, tobacco and alcohol stay private. */
export default function FriendScreen() {
  const params = useLocalSearchParams<{ uid: string }>();
  const id = typeof params.uid === 'string' ? params.uid : '';
  const { uid } = useSignedIn();
  const ranking = useFriendsRanking();
  const { person, loading, error } = usePerson(id);
  const [busy, setBusy] = useState<'add' | 'remove' | null>(null);
  const [actionError, setActionError] = useState<unknown>(null);
  const [flashNode, flash] = useFlash();

  // Your own invite link.
  if (id === uid) return <ToYou />;

  if (loading || error || !person) {
    return (
      <Screen contentStyle={{ paddingTop: S.md }}>
        <BackLink label="Friends" />
        {loading ? (
          <Loading />
        ) : error ? (
          <Notice tone="error">{friendlyError(error)}</Notice>
        ) : (
          <EmptyState title="Bu kişi bulunamadı" body="Link eski ya da hatalı olabilir; hesap silinmiş de olabilir." />
        )}
      </Screen>
    );
  }

  const first = firstName(person.name);
  // Sample friends cannot be followed or unfollowed: they always count as friends.
  const isFriend = person.demo || ranking.friendIds.includes(person.id);
  const rank = ranking.rows.find((r) => r.id === person.id)?.rank;
  const sub = rank !== undefined ? `Friends'te ${rank}.` : !ranking.loading && !isFriend ? 'Henüz arkadaşın değil' : null;
  const privacy =
    `${genitive(first)} uyku, öğün, sigara ve alkol kayıtları gizli. ` + 'Arkadaşlar birbirinin yalnızca skorunu, serisini ve rozetlerini görür.';

  const add = async () => {
    setBusy('add');
    setActionError(null);
    try {
      await addFriend(uid, person.id);
      flash(`${first} arkadaşlarına eklendi`);
    } catch (e) {
      setActionError(e);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setBusy('remove');
    setActionError(null);
    try {
      await removeFriend(uid, person.id);
      flash(`${first} arkadaşlarından çıkarıldı`);
    } catch (e) {
      setActionError(e);
    } finally {
      setBusy(null);
    }
  };

  const cheer = async () => {
    setActionError(null);
    try {
      if ((await shareOrCopy(cheerPerson(first, person))) === 'copied') flash('Tebrik mesajı panoya kopyalandı');
    } catch (e) {
      setActionError(e);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen contentStyle={{ paddingTop: S.md }}>
        <BackLink label="Friends" />
        <Row gap={S.lg}>
          <PersonAvatar letter={person.avatar} large />
          <View style={styles.who}>
            <View style={styles.nameRow}>
              <H2 style={{ flexShrink: 1 }}>{person.name}</H2>
              {person.demo ? (
                <View>
                  <Tag label="Örnek" />
                </View>
              ) : null}
            </View>
            {sub ? <Small>{sub}</Small> : null}
          </View>
        </Row>

        {person.score !== null ? (
          <View style={{ gap: 4 }}>
            <View style={styles.scoreRow} accessible accessibilityLabel={`Sağlık skoru ${person.score} / 1000`}>
              <Text style={styles.score}>{person.score}</Text>
              <Text style={[typo.body, { color: C.mute }]}>/ 1000</Text>
            </View>
            {person.delta !== null ? <ChangePill delta={person.delta} since="day" /> : null}
          </View>
        ) : (
          <Small>Henüz sağlık skoru yok.</Small>
        )}

        <Row gap={S.sm} style={{ alignItems: 'stretch' }}>
          <Tile label="Kayıt serisi" value={`${person.streak} gün`} accessibilityLabel={`Kayıt serisi: ${person.streak} gün`} style={styles.tile}>
            <ProgressBar value={person.streak / STREAK_GOAL} />
          </Tile>
          <Tile
            label="Rozetler"
            value={String(person.badges.length)}
            unit={` / ${BADGES.length}`}
            accessibilityLabel={`Rozetler: ${BADGES.length} rozetten ${countOf(person.badges.length)}`}
            style={styles.tile}>
            <Segments filled={person.badges.length} total={BADGES.length} />
          </Tile>
        </Row>
        {person.badges.length > 0 ? <BadgePills names={person.badges} /> : <Small>Henüz rozeti yok.</Small>}

        {actionError ? <Notice tone="error">{friendlyError(actionError)}</Notice> : null}
        {ranking.loading && !person.demo ? null : isFriend ? (
          <CheerButton onPress={cheer} />
        ) : (
          <Button label="Arkadaş ekle" onPress={add} loading={busy === 'add'} accessibilityLabel={`Arkadaş ekle: ${person.name}`} />
        )}
        <Note>{privacy}</Note>
        {isFriend && !person.demo && !ranking.loading ? (
          <Button label="Arkadaşlıktan çıkar" variant="quiet" onPress={remove} loading={busy === 'remove'} />
        ) : null}
      </Screen>
      {flashNode}
    </View>
  );
}

/**
 * Sends your own profile link to the You tab. A plain <Redirect> would leave this screen on the
 * Friends stack, and every later visit to Friends would bounce to You again; so it pops itself first.
 */
function ToYou() {
  const router = useRouter();
  useFocusEffect(() => {
    if (router.canDismiss()) router.dismiss();
    router.navigate('/you');
  });
  return null;
}

const styles = StyleSheet.create({
  who: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: S.sm },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: S.sm },
  score: { ...num(64, 'extrabold'), lineHeight: 64, letterSpacing: -2 },
  tile: { paddingVertical: 10 },
});
