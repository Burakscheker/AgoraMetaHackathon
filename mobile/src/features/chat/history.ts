import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';

import { db } from '@/lib/firebase';

import type { Message } from './store';

/**
 * The day's conversation, saved so it survives closing the app and follows the account to another
 * device: users/{uid}/chats/{yyyy-mm-dd} = { date, messages, updatedAt }. Private to the owner
 * (firestore.rules: every users/{uid} subcollection). Only finished states are kept: a card that
 * was mid-way when the app closed comes back as it was before.
 */

/** A day's chat stays well under Firestore's 1 MB document limit at this length. */
const MAX_MESSAGES = 200;

const chatDoc = (uid: string, date: string) => doc(db, 'users', uid, 'chats', date);

/** Settles states that only make sense while a reply is in flight. */
function settle(m: Message): Message {
  if (m.kind === 'confirm' && m.state === 'adding') return { ...m, state: m.total ? 'added' : 'open' };
  if (m.kind === 'followup' && m.state === 'busy') return { ...m, state: 'open', chosen: undefined };
  return m;
}

/** JSON round trip: drops undefined fields, which Firestore would otherwise reject in arrays. */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export async function loadChat(uid: string, date: string): Promise<Message[]> {
  const snap = await getDoc(chatDoc(uid, date));
  const messages = (snap.data()?.messages ?? []) as Message[];
  return Array.isArray(messages) ? messages.map(settle) : [];
}

export async function saveChat(uid: string, date: string, messages: Message[]): Promise<void> {
  await setDoc(chatDoc(uid, date), { date, messages: plain(messages.slice(-MAX_MESSAGES).map(settle)), updatedAt: serverTimestamp() });
}
