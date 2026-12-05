import { StyleSheet, Text } from 'react-native';

import { watchLeaderboard } from '@/data/profile';
import { useLive } from '@/data/useLive';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { Avatar, Notice, Row, Screen, Small } from '@/ui/components';
import { C, S } from '@/ui/theme';

/** Top 20 by health score (server/lib/scoring). */
export default function LeaderboardScreen() {
  const { uid } = useSignedIn();
  const board = useLive('leaderboard', watchLeaderboard, []);

  return (
    <Screen edges={['bottom']}>
      <Small>1000 üzerinden sağlık skorları. Yalnızca skor paylaşılır; arkasındaki cevaplar gizli kalır.</Small>
      {!board.loading && board.data.length === 0 && <Small>Henüz kimsenin skoru yok. Profil sekmesinden ankete başla.</Small>}
      {board.error && <Notice tone="error">{friendlyError(board.error)}</Notice>}
      {board.data.map((u, i) => (
        <Row key={u.id} gap={S.md} style={[styles.row, u.id === uid && { backgroundColor: C.soft }]}>
          <Text style={styles.rank}>{i + 1}</Text>
          <Avatar letter={u.avatar} size={32} tone={i === 0 ? 'acc' : 'ink'} />
          <Text style={styles.name} numberOfLines={1}>
            {u.displayName}
            {u.id === uid ? ' (sen)' : ''}
          </Text>
          <Small>{u.badges.length} rozet</Small>
          <Text style={styles.points}>{Math.round(u.healthScore ?? 0)}</Text>
        </Row>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { borderBottomWidth: 1, borderBottomColor: C.line, paddingVertical: S.sm, paddingHorizontal: S.sm, borderRadius: 6 },
  rank: { width: 22, fontSize: 15, color: C.mute, fontVariant: ['tabular-nums'] },
  name: { flex: 1, fontSize: 15, color: C.ink },
  points: { minWidth: 44, textAlign: 'right', fontSize: 17, color: C.acc, fontVariant: ['tabular-nums'] },
});
