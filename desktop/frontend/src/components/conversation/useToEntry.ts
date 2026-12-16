import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { ConversationRowsPlace } from "./ConversationRows";
import type { KeptFolds } from "./keptFolds";

// A fold just opened is drawn within a few frames, or it was scrolled past.
const FRAMES = 12;

/**
 * Brings the reader to entry `id`, in `row`. One folded into that row with a
 * turn's work has the work opened, and `folded` says the row it's in since.
 */
export type ToEntry = (id: string, row: string, folded?: () => string | undefined) => void;

export function useToEntry(
  kept: KeptFolds,
  place: RefObject<ConversationRowsPlace | null>,
  leaveEnd: () => void,
): ToEntry {
  const frame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  return useCallback(
    (id, row, folded) => {
      cancelAnimationFrame(frame.current);
      if (folded) kept.show(row);
      let at = place.current?.toRow(row) ? row : undefined;
      leaveEnd();
      if (!folded) return;
      const settle = (left: number) => {
        if (place.current?.toEntry(id)) {
          leaveEnd();
          return;
        }
        // Its work opening can have put it on a row that wasn't in the list.
        const now = folded() ?? row;
        if (at !== now && place.current?.toRow(now)) at = now;
        if (left > 0) frame.current = requestAnimationFrame(() => settle(left - 1));
      };
      frame.current = requestAnimationFrame(() => settle(FRAMES));
    },
    [kept, place, leaveEnd],
  );
}
