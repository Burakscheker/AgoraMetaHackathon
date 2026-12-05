"use client";

import { useEffect, useState } from "react";
import { repo } from "./repo";

/**
 * Loads data from the repo and loads it again whenever the repo reports a change
 * (a review in the teacher tab shows up in the student tab without a reload).
 * `key` must change whenever `load` would return something else, e.g. the selected student id.
 */
export function useRepoData<T>(key: string, load: () => Promise<T>): T | undefined {
  const [state, setState] = useState<{ key: string; data: T } | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    const refresh = () => {
      load().then(
        (data) => {
          if (alive) setState({ key, data });
        },
        () => {},
      );
    };
    refresh();
    const unsubscribe = repo.subscribe(refresh);
    return () => {
      alive = false;
      unsubscribe();
    };
    // `load` is a fresh closure on every render; `key` names what it loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Data loaded for a previous key is never shown for the new one.
  return state?.key === key ? state.data : undefined;
}
