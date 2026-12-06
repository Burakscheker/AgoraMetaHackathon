import { addDoc, collection, limit, onSnapshot, orderBy, query, serverTimestamp } from 'firebase/firestore';

import { db } from '@/lib/firebase';
import { fromSavedLab, toSavedLab } from '@/services/labs';
import type { LabResult } from '@/services/labs';

import type { Subscribe } from './useLive';

/**
 * Saved blood tests: users/{uid}/labs/{auto}, one document per test the person chose to keep
 * (services/labs.ts SavedLab plus createdAt). Nothing is written here on its own: only "Save result"
 * on the result screen does. The security rules keep the collection private to its owner.
 */

const labsCol = (uid: string) => collection(db, 'users', uid, 'labs');

/** Keeps a read result. The sample is refused: it is not the person's own test. */
export async function saveLab(uid: string, result: LabResult): Promise<void> {
  const saved = toSavedLab(result);
  if (!saved) throw new Error('A sample result cannot be saved.');
  await addDoc(labsCol(uid), { ...saved, createdAt: serverTimestamp() });
}

/** The test saved last, or null when there is none (or it cannot be read). */
export const watchLatestLab =
  (uid: string): Subscribe<LabResult | null> =>
  (onData, onError) =>
    onSnapshot(query(labsCol(uid), orderBy('createdAt', 'desc'), limit(1)), (s) => onData(s.empty ? null : fromSavedLab(s.docs[0].data())), onError);
