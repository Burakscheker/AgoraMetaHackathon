import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { isoDay } from './dates';

/**
 * Today as yyyy-mm-dd, kept current past midnight and when the app returns to the foreground.
 * Tab screens stay mounted for days, and the React Compiler keeps a plain isoDay() from the first
 * render, so screens that show "today" read it from here.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => isoDay());
  useEffect(() => {
    const refresh = () => setToday(isoDay());
    const now = new Date();
    const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = setTimeout(refresh, nextMidnight.getTime() - now.getTime() + 1000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [today]);
  return today;
}
