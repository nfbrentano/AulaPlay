"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { QueryDocumentSnapshot } from "firebase/firestore";
import {
  listFinishedMatches,
  type SavedTeacherSessionEntry,
} from "@/lib/teacher-firestore";

export interface FinishedMatchesState {
  items: SavedTeacherSessionEntry[];
  cursor: QueryDocumentSnapshot | null;
  /** The first page arrived. */
  started: boolean;
  loading: boolean;
  failed: boolean;
}

const EMPTY: FinishedMatchesState = {
  items: [],
  cursor: null,
  started: false,
  loading: false,
  failed: false,
};

/**
 * Reads finished matches page by page, only while the screen asks for more:
 * `pageSize` is 0 when what is loaded is enough.
 */
export function useFinishedMatches(
  uid: string | undefined,
  pageSize: (state: FinishedMatchesState) => number,
) {
  const [state, setState] = useState<FinishedMatchesState>(EMPTY);
  // Ignores answers that arrive after a reload or a change of account.
  const generation = useRef(0);
  const busy = useRef(false);

  const reset = useCallback(() => {
    generation.current += 1;
    busy.current = false;
    setState(EMPTY);
  }, []);

  useEffect(() => reset, [reset, uid]);

  const size =
    !uid || state.failed || (state.started && !state.cursor) ? 0 : pageSize(state);

  useEffect(() => {
    if (!uid || size <= 0 || busy.current) return;
    busy.current = true;
    const current = generation.current;
    setState((prev) => ({ ...prev, loading: true }));
    void listFinishedMatches(uid, size, state.cursor)
      .then((page) => {
        if (current !== generation.current) return;
        busy.current = false;
        setState((prev) => ({
          items: [...prev.items, ...page.items],
          cursor: page.cursor,
          started: true,
          loading: false,
          failed: false,
        }));
      })
      .catch(() => {
        if (current !== generation.current) return;
        busy.current = false;
        setState((prev) => ({ ...prev, loading: false, failed: true }));
      });
  }, [size, state.cursor, uid]);

  const retry = useCallback(
    () => setState((prev) => ({ ...prev, failed: false })),
    [],
  );

  const change = useCallback(
    (update: (items: SavedTeacherSessionEntry[]) => SavedTeacherSessionEntry[]) =>
      setState((prev) => ({ ...prev, items: update(prev.items) })),
    [],
  );

  return { ...state, retry, reload: reset, change };
}
