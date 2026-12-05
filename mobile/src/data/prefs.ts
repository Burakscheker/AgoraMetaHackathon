import { doc, onSnapshot, setDoc } from 'firebase/firestore';

import { db } from '@/lib/firebase';

import type { Subscribe } from './useLive';
import type { PrefsDoc } from './types';

const prefsDoc = (uid: string) => doc(db, 'users', uid, 'settings', 'prefs');

export const DEFAULT_PREFS: PrefsDoc = { eveningReminder: true, cheers: true };

export const watchPrefs =
  (uid: string): Subscribe<PrefsDoc> =>
  (onData, onError) =>
    onSnapshot(prefsDoc(uid), (s) => onData({ ...DEFAULT_PREFS, ...(s.data() as Partial<PrefsDoc> | undefined) }), onError);

export async function setPrefs(uid: string, patch: Partial<PrefsDoc>): Promise<void> {
  await setDoc(prefsDoc(uid), patch, { merge: true });
}
