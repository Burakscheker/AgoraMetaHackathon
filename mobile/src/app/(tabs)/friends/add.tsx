import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { addFriend, searchPeople, watchFriendIds } from '@/data/friends';
import { watchLeaderboard } from '@/data/profile';
import type { UserProfile, WithId } from '@/data/types';
import { useLive } from '@/data/useLive';
import { InputField, Loading, PersonAvatar } from '@/features/friends/parts';
import { shareOrCopy } from '@/features/friends/share';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { firstName } from '@/lib/format';
import { BackLink, Button, Card, H2, ListCard, ListRow, Notice, Row, Screen, Section, Small, useFlash } from '@/ui/components';
import { S, typo } from '@/ui/theme';

type Person = WithId<UserProfile>;

/** Add a friend: your invite link, a search by name, and people on Agora you may know. */
export default function AddFriendScreen() {
  const { uid } = useSignedIn();
  const friendIds = useLive(uid, watchFriendIds(uid), [] as string[]);
  const board = useLive('leaderboard', watchLeaderboard, []);
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ q: string; people: Person[]; error: unknown }>({ q: '', people: [], error: null });
  // People added on this visit stay listed, marked "Eklendi", instead of vanishing from the suggestions.
  const [added, setAdded] = useState<string[]>([]);
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState<unknown>(null);
  const [flashNode, flash] = useFlash();

  const link = Linking.createURL(`/friends/person/${uid}`);
  const q = query.trim();

  useEffect(() => {
    if (q.length < 2) return;
    let current = true;
    const timer = setTimeout(() => {
      searchPeople(q).then(
        (people) => {
          if (current) setFound({ q, people, error: null });
        },
        (e: unknown) => {
          if (current) setFound({ q, people: [], error: e });
        },
      );
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [q]);

  const searched = q.length >= 2 && found.q === q;
  const searching = q.length >= 2 && !searched;
  const suggestions = board.data.filter((p) => p.id !== uid && (!friendIds.data.includes(p.id) || added.includes(p.id)));

  const copy = async () => {
    setError(null);
    try {
      await Clipboard.setStringAsync(link);
      flash('Kopyalandı');
    } catch (e) {
      setError(e);
    }
  };

  const share = async () => {
    setError(null);
    try {
      if ((await shareOrCopy(`Agora'da arkadaş olalım: ${link}`)) === 'copied') flash('Paylaşım açılamadı; davet mesajı kopyalandı');
    } catch (e) {
      setError(e);
    }
  };

  const add = async (person: Person) => {
    setError(null);
    setPending((ids) => [...ids, person.id]);
    try {
      await addFriend(uid, person.id);
      setAdded((ids) => [...ids, person.id]);
      flash(`${firstName(person.displayName)} eklendi`);
    } catch (e) {
      setError(e);
    } finally {
      setPending((ids) => ids.filter((id) => id !== person.id));
    }
  };

  const rows = (people: readonly Person[]) =>
    people.map((p, i) => (
      <PersonRow
        key={p.id}
        person={p}
        state={p.id === uid ? 'me' : friendIds.data.includes(p.id) ? 'friend' : 'new'}
        busy={pending.includes(p.id)}
        last={i === people.length - 1}
        onAdd={() => add(p)}
      />
    ));

  return (
    <View style={{ flex: 1 }}>
      <Screen contentStyle={{ paddingTop: S.md }}>
        <BackLink label="Friends" />
        <H2>Arkadaş ekle</H2>
        <Card>
          <View style={{ gap: 2 }}>
            <Small>Davet linkin</Small>
            <Text style={typo.bodySemibold} numberOfLines={1} ellipsizeMode="middle">
              {link}
            </Text>
          </View>
          <Row>
            <Button label="Kopyala" variant="outline" size="md" onPress={copy} accessibilityLabel="Davet linkini kopyala" style={{ flex: 1 }} />
            <Button label="Paylaş" size="md" onPress={share} accessibilityLabel="Davet linkini paylaş" style={{ flex: 1 }} />
          </Row>
        </Card>

        <InputField
          label="Kullanıcı adıyla bul"
          placeholder="Adıyla ara"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="words"
          autoCorrect={false}
          returnKeyType="search"
          clearButtonMode="while-editing"
        />
        {error ? <Notice tone="error">{friendlyError(error)}</Notice> : null}
        {/* Without the friends list every row would offer "Ekle". */}
        {friendIds.error ? <Notice tone="error">{friendlyError(friendIds.error)}</Notice> : null}
        {q.length === 1 ? <Small>En az 2 harf yaz.</Small> : null}
        {searching ? <Loading /> : null}
        {searched && found.error ? <Notice tone="error">{friendlyError(found.error)}</Notice> : null}
        {searched && !found.error ? (
          found.people.length > 0 ? (
            <ListCard>{rows(found.people)}</ListCard>
          ) : (
            <Small>“{q}” ile başlayan bir ad bulunamadı.</Small>
          )
        ) : null}

        <Section title="Agora'da tanıyor olabileceklerin">
          {board.error ? (
            <Notice tone="error">{friendlyError(board.error)}</Notice>
          ) : board.loading || friendIds.loading ? (
            <Loading />
          ) : suggestions.length > 0 ? (
            <ListCard>{rows(suggestions)}</ListCard>
          ) : (
            <Small>Şimdilik önerecek kimse yok. Davet linkini paylaşarak başlayabilirsin.</Small>
          )}
        </Section>
      </Screen>
      {flashNode}
    </View>
  );
}

/** A person found or suggested: letter avatar, name, score, and "Ekle", "Eklendi" or "Sen". */
function PersonRow({ person, state, busy, last, onAdd }: { person: Person; state: 'me' | 'friend' | 'new'; busy: boolean; last: boolean; onAdd: () => void }) {
  return (
    <ListRow
      last={last}
      minHeight={60}
      left={<PersonAvatar letter={person.avatar} />}
      title={
        <Text style={typo.body} numberOfLines={1}>
          {person.displayName}
        </Text>
      }
      subtitle={
        <Text style={[typo.small, { fontVariant: ['tabular-nums'] }]}>
          {person.healthScore === undefined ? 'Henüz skoru yok' : `Sağlık skoru ${Math.round(person.healthScore)}`}
        </Text>
      }
      right={
        state === 'new' ? (
          <Button label="Ekle" variant="outline" size="md" loading={busy} onPress={onAdd} accessibilityLabel={`Arkadaş ekle: ${person.displayName}`} />
        ) : (
          <Small>{state === 'me' ? 'Sen' : 'Eklendi'}</Small>
        )
      }
    />
  );
}
