import { useEffect, useState } from 'react';

export type Subscribe<T> = (onData: (value: T) => void, onError: (error: Error) => void) => () => void;

export interface Live<T> {
  data: T;
  error: Error | null;
  loading: boolean;
}

/**
 * Keeps a Firestore listener open while mounted. `key` names the subscription: when it changes
 * the old listener closes and a new one opens; null means there is nothing to watch.
 * Data from a previous key is never shown under a new one.
 */
export function useLive<T>(key: string | null, subscribe: Subscribe<T>, initial: T): Live<T> {
  const [state, setState] = useState<Live<T> & { key: string | null }>({ key, data: initial, error: null, loading: key !== null });

  useEffect(() => {
    if (key === null) return;
    return subscribe(
      (data) => setState({ key, data, error: null, loading: false }),
      (error) => setState((s) => ({ key, data: s.key === key ? s.data : initial, error, loading: false })),
    );
    // `key` identifies the subscription; `subscribe` and `initial` are new objects every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (state.key !== key) return { data: initial, error: null, loading: key !== null };
  return state;
}
