import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { PostCard } from '@/components/PostCard';
import { watchFeed } from '@/data/posts';
import { useLive } from '@/data/useLive';
import { friendlyError } from '@/lib/errors';
import { Card, H1, Mono, Notice, Pill, Row, Screen, Small } from '@/ui/components';

/** The in-app social feed: posts and shared Future me cards from everyone, newest first. */
export default function FeedScreen() {
  const router = useRouter();
  const feed = useLive('feed', watchFeed, []);

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ gap: 6 }}>
          <Mono>Feed</Mono>
          <H1>Good days, shared.</H1>
        </View>
        <Pill label="New post" onPress={() => router.push('/post/new')} />
      </Row>
      {feed.error && <Notice tone="error">{friendlyError(feed.error)}</Notice>}
      {!feed.loading && feed.data.length === 0 && !feed.error && (
        <Card>
          <Small>No posts yet. Share a Future me card from Today, or write the first post.</Small>
        </Card>
      )}
      {feed.data.map((p) => (
        <PostCard key={p.id} post={p} />
      ))}
    </Screen>
  );
}
