import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Image } from 'react-native';

import { createPost, MAX_POST_LENGTH } from '@/data/posts';
import { useSignedIn } from '@/lib/auth';
import { friendlyError } from '@/lib/errors';
import { pickImage } from '@/services/media';
import type { PickedImage } from '@/services/media';
import { recordActivity } from '@/services/scoring';
import { Field, Ghost, Notice, Pill, Row, Screen, Small } from '@/ui/components';

export default function NewPostScreen() {
  const router = useRouter();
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
      await createPost(author, { text, image: image?.uri ?? null });
      await recordActivity(uid, { type: 'post_created', meta: { withImage: image !== null } }, profile?.badges ?? []);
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
        label="Ne paylaşmak istersin?"
        value={text}
        onChangeText={setText}
        multiline
        maxLength={MAX_POST_LENGTH}
        placeholder="İyi bir gece, bir öğün, küçük bir başarı…"
      />
      <Small>
        {text.length}/{MAX_POST_LENGTH}
      </Small>
      {image && <Image source={{ uri: image.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 6 }} resizeMode="cover" />}
      <Row style={{ flexWrap: 'wrap' }}>
        <Ghost small label={image ? 'Fotoğrafı değiştir' : 'Fotoğraf ekle'} onPress={() => attach('library')} />
        <Ghost small label="Kamera" onPress={() => attach('camera')} />
        {image && <Ghost small label="Fotoğrafı kaldır" onPress={() => setImage(null)} />}
      </Row>
      <Pill label="Paylaş" onPress={submit} loading={busy} disabled={!text.trim() && !image} />
    </Screen>
  );
}
