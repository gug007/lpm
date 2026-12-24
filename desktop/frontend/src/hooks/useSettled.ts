import { useCallback, useLayoutEffect, useRef } from "react";

// Longer than the gap between the clicks of a double click.
const SETTLE_MS = 500;

/** Whether `shown` has been on screen long enough for a click to be meant for
 *  it, and not for what was under the pointer a moment before. */
export function useSettled(shown: string): () => boolean {
  const since = useRef(0);
  useLayoutEffect(() => {
    since.current = performance.now();
  }, [shown]);
  return useCallback(() => performance.now() - since.current >= SETTLE_MS, []);
}
