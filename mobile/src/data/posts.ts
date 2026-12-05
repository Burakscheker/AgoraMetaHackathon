import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';

import { db } from '@/lib/firebase';

import type { Subscribe } from './useLive';
import { withId } from './types';
import type { FutureCard, PostDoc, WithId } from './types';

const postsCol = collection(db, 'posts');
const likeDoc = (postId: string, uid: string) => doc(db, 'posts', postId, 'likes', uid);

export const MAX_POST_LENGTH = 500;

/** The 50 newest posts, live. */
export const watchFeed: Subscribe<WithId<PostDoc>[]> = (onData, onError) =>
  onSnapshot(
    query(postsCol, orderBy('createdAt', 'desc'), limit(50)),
    (s) => onData(s.docs.map((d) => withId<PostDoc>(d))),
    onError,
  );

export interface Author {
  uid: string;
  displayName: string;
  avatar: string;
}

export async function createPost(
  author: Author,
  input: { text: string; image: string | null; card: FutureCard | null },
): Promise<void> {
  await addDoc(postsCol, {
    authorId: author.uid,
    authorName: author.displayName,
    authorAvatar: author.avatar,
    text: input.text.trim().slice(0, MAX_POST_LENGTH),
    image: input.image,
    card: input.card,
    likeCount: 0,
    createdAt: serverTimestamp(),
  });
}

export async function deletePost(postId: string): Promise<void> {
  await deleteDoc(doc(postsCol, postId));
}

/** Like or unlike in one batch; the rules keep likeCount equal to the number of like documents. */
export async function setLiked(postId: string, uid: string, liked: boolean): Promise<void> {
  const batch = writeBatch(db);
  if (liked) batch.set(likeDoc(postId, uid), { at: serverTimestamp() });
  else batch.delete(likeDoc(postId, uid));
  batch.update(doc(postsCol, postId), { likeCount: increment(liked ? 1 : -1) });
  await batch.commit();
}

export const watchLiked =
  (postId: string, uid: string): Subscribe<boolean> =>
  (onData, onError) =>
    onSnapshot(likeDoc(postId, uid), (s) => onData(s.exists()), onError);
