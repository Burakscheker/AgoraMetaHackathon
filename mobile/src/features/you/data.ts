import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { withId } from '@/data/types';
import type { DayDoc, HealthSetupDoc, WithId } from '@/data/types';
import type { Subscribe } from '@/data/useLive';
import { daysAgo } from '@/lib/dates';
import { db } from '@/lib/firebase';
import { getHealthSetup } from '@/services/health';

/** Closed days of the last `days` days including today, oldest first (watchDays keeps only the last 30). */
export const watchDaysSince =
  (uid: string, days: number): Subscribe<WithId<DayDoc>[]> =>
  (onData, onError) =>
    onSnapshot(
      query(collection(db, 'users', uid, 'days'), where('date', '>=', daysAgo(days - 1)), orderBy('date', 'asc')),
      (s) => onData(s.docs.map((d) => withId<DayDoc>(d))),
      onError,
    );

interface SetupState {
  uid: string;
  data: HealthSetupDoc | null;
  error: Error | null;
  loading: boolean;
}

/** The health-score setup (daily targets, body), read once per screen. */
export function useHealthSetup(uid: string): SetupState {
  const [state, setState] = useState<SetupState>({ uid, data: null, error: null, loading: true });
  useEffect(() => {
    let live = true;
    getHealthSetup(uid).then(
      (data) => {
        if (live) setState({ uid, data, error: null, loading: false });
      },
      (e: unknown) => {
        if (live) setState({ uid, data: null, error: e instanceof Error ? e : new Error(String(e)), loading: false });
      },
    );
    return () => {
      live = false;
    };
  }, [uid]);
  return state.uid === uid ? state : { uid, data: null, error: null, loading: true };
}
