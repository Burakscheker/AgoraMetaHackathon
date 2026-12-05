import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { PostCard } from '@/components/PostCard';
import { watchFeed } from '@/data/posts';
import { useLive } from '@/data/useLive';
import { friendlyError } from '@/lib/errors';
import { Card, H1, Mono, Notice, Pill, Row, Screen, Small } from '@/ui/components';

/** The app's own social feed, newest first. */
export default function FeedScreen() {
  const router = useRouter();
  const feed = useLive('feed', watchFeed, []);

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ gap: 6 }}>
          <Mono>Akış</Mono>
          <H1>İyi günler, paylaşıldı.</H1>
        </View>
        <Pill label="Paylaş" onPress={() => router.push('/post/new')} />
      </Row>
      {feed.error && <Notice tone="error">{friendlyError(feed.error)}</Notice>}
      {!feed.loading && feed.data.length === 0 && !feed.error && (
        <Card>
          <Small>Henüz paylaşım yok. İlk paylaşımı sen yap.</Small>
        </Card>
      )}
      {feed.data.map((p) => (
        <PostCard key={p.id} post={p} />
      ))}
    </Screen>
  );
}
