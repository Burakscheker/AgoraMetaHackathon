import { useEffect, useState } from 'react';

import type { HealthSetupDoc } from '@/data/types';
import { getDay, getHealthSetup } from '@/services/health';

/** The health survey and daily targets (users/{uid}/settings/health), read once; null when missing or unreadable. */
export function useHealthSetup(uid: string): { setup: HealthSetupDoc | null; loading: boolean } {
  const [state, setState] = useState<{ uid: string; setup: HealthSetupDoc | null } | null>(null);
  useEffect(() => {
    let live = true;
    getHealthSetup(uid)
      .catch(() => null)
      .then((setup) => {
        if (live) setState({ uid, setup });
      });
    return () => {
      live = false;
    };
  }, [uid]);
  return state?.uid === uid ? { setup: state.setup, loading: false } : { setup: null, loading: true };
}

/** Whether today is already closed into the health score (users/{uid}/days/{today}), read once; false until known. */
export function useTodayClosed(uid: string): boolean {
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    let live = true;
    getDay(uid)
      .then((day) => {
        if (live) setClosed(day !== null);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [uid]);
  return closed;
}
