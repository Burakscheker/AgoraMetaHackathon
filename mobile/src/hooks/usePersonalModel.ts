import { useMemo } from 'react';

import { isoDate, toNight, watchNights } from '@/data/nights';
import { useLive } from '@/data/useLive';
import { eceNights, fitPersonal, MIN_NIGHTS } from '@/engine';

/**
 * The personal model behind Today: fitted on the signed-in person's logged nights, or on
 * Ece's synthetic nights until they have logged MIN_NIGHTS of their own.
 */
export function usePersonalModel(uid: string) {
  const live = useLive(uid, watchNights(uid), []);
  const docs = live.data;
  const own = docs.length >= MIN_NIGHTS;

  const { nights, dates } = useMemo(() => {
    if (own) return { nights: docs.map(toNight), dates: docs.map((d) => d.date) };
    const today = new Date();
    return {
      nights: eceNights(),
      dates: eceNights().map((_, i) => {
        const d = new Date(today);
        d.setDate(d.getDate() - (30 - i));
        return isoDate(d);
      }),
    };
  }, [own, docs]);

  const model = useMemo(() => fitPersonal(nights), [nights]);

  return { model, nights, dates, logged: docs.length, usingPersona: !own, loading: live.loading, error: live.error };
}
