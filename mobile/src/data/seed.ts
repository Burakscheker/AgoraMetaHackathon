import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';

import { ECE_CURRENT, eceNights } from '@/engine';
import { db } from '@/lib/firebase';

import { isoDate } from './nights';

/**
 * Fills an account with Ece's 30 synthetic nights (the last one is last night) and her habits,
 * so every screen has data on stage. The numbers are the demo page's, to the last digit.
 */
export async function seedDemoPersona(uid: string): Promise<void> {
  const batch = writeBatch(db);
  const today = new Date();
  eceNights().forEach((n, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() - (30 - i));
    const date = isoDate(d);
    batch.set(doc(db, 'users', uid, 'nights', date), {
      date,
      lastCaffeine: n.c,
      screenOff: n.s,
      bedtime: n.b,
      sleepHours: n.sl,
      focusHours: n.fo,
      energy: n.en,
      source: 'demo',
      createdAt: serverTimestamp(),
    });
  });
  batch.set(doc(db, 'users', uid, 'settings', 'habits'), { ...ECE_CURRENT, updatedAt: serverTimestamp() });
  await batch.commit();
}
