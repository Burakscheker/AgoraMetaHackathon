import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image } from 'react-native';

import { FutureCardView } from '@/components/FutureCardView';
import { createPost, MAX_POST_LENGTH } from '@/data/posts';
import type { FutureCard } from '@/data/types';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { pickImage } from '@/services/media';
import type { PickedImage } from '@/services/media';
import { recordActivity } from '@/services/scoring';
import { Field, Ghost, Notice, Pill, Row, Screen, Small } from '@/ui/components';

export default function NewPostScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ card?: string }>();
  const card = useMemo<FutureCard | null>(() => {
    try {
      return params.card ? (JSON.parse(params.card) as FutureCard) : null;
    } catch {
      return null;
    }
  }, [params.card]);
  const { uid, author, profile } = useSignedIn();
  const [text, setText] = useState('');
  const [image, setImage] = useState<PickedImage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const attach = async (source: 'camera' | 'library') => {
    setError(null);
    try {
      const picked = await pickImage(source);
      if (picked) setImage(picked);
    } catch (e) {
      setError(friendlyError(e));
    }
  };

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await createPost(author, { text, image: image?.uri ?? null, card });
      await recordActivity(uid, { type: card ? 'card_shared' : 'post_created', meta: { withImage: image !== null } }, profile?.badges ?? []);
      router.back();
    } catch (e) {
      setError(friendlyError(e));
      setBusy(false);
    }
  };

  return (
    <Screen edges={['bottom']}>
      {error && <Notice tone="error">{error}</Notice>}
      <Field
        label={card ? 'Say something about your future self' : 'What’s up?'}
        value={text}
        onChangeText={setText}
        multiline
        maxLength={MAX_POST_LENGTH}
        placeholder={card ? 'One change, two futures…' : 'A good night, a meal, a small win…'}
      />
      <Small>
        {text.length}/{MAX_POST_LENGTH}
      </Small>
      {card && <FutureCardView card={card} compact />}
      {image && <Image source={{ uri: image.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 6 }} resizeMode="cover" />}
      <Row style={{ flexWrap: 'wrap' }}>
        <Ghost small label={image ? 'Change photo' : 'Add photo'} onPress={() => attach('library')} />
        <Ghost small label="Camera" onPress={() => attach('camera')} />
        {image && <Ghost small label="Remove photo" onPress={() => setImage(null)} />}
      </Row>
      <Pill label="Post" onPress={submit} loading={busy} disabled={!text.trim() && !image && !card} />
    </Screen>
  );
}
