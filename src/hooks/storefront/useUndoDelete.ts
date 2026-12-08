import { useCallback, useEffect, useRef, useState } from "react";

const UNDO_TIMEOUT_MS = 5000;

export interface UseUndoDeleteResult<T extends { id: string; name: string }> {
  pendingItem: T | null;
  undoError: string | null;
  queueDelete: (item: T) => void;
  undoDelete: () => void;
  clearUndoError: () => void;
}

/**
 * Optimistically hides a deleted item for 5 seconds with an Undo window before
 * committing the permanent delete. Flushes immediately if another delete is queued
 * or the component unmounts.
 */
export function useUndoDelete<T extends { id: string; name: string }>(
  onCommitDelete: (item: T) => Promise<void>,
): UseUndoDeleteResult<T> {
  const [pendingItem, setPendingItem] = useState<T | null>(null);
  const [undoError, setUndoError] = useState<string | null>(null);

  const pendingRef = useRef<T | null>(null);
  const timerRef = useRef<number | null>(null);
  const commitRef = useRef(onCommitDelete);
  commitRef.current = onCommitDelete;

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const commitItem = useCallback(async (item: T) => {
    try {
      await commitRef.current(item);
    } catch (err) {
      setUndoError(err instanceof Error ? err.message : `Could not delete "${item.name}".`);
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimer();
      const dangling = pendingRef.current;
      if (dangling) {
        pendingRef.current = null;
        void commitRef.current(dangling);
      }
    };
  }, [clearTimer]);

  const queueDelete = useCallback(
    (item: T) => {
      setUndoError(null);
      clearTimer();
      const previous = pendingRef.current;
      if (previous && previous.id !== item.id) {
        pendingRef.current = null;
        void commitItem(previous);
      }
      pendingRef.current = item;
      setPendingItem(item);
      if (typeof window !== "undefined") {
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          const target = pendingRef.current;
          pendingRef.current = null;
          setPendingItem(null);
          if (target) {
            void commitItem(target);
          }
        }, UNDO_TIMEOUT_MS);
      }
    },
    [clearTimer, commitItem],
  );

  const undoDelete = useCallback(() => {
    clearTimer();
    pendingRef.current = null;
    setPendingItem(null);
  }, [clearTimer]);

  const clearUndoError = useCallback(() => setUndoError(null), []);

  return { pendingItem, undoError, queueDelete, undoDelete, clearUndoError };
}
