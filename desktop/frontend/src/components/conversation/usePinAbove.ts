import { useCallback, useEffect, useLayoutEffect, useState, type RefObject } from "react";
import { pinAbove, type PlacedPin } from "../../conversation/chatPins";
import type { ConversationRowsPlace } from "./ConversationRows";

// Which of the pins the bar shows as the reader scrolls (`pinAbove`). One not
// loaded yet is above everything that is.
export function usePinAbove(
  scroller: RefObject<HTMLDivElement | null>,
  place: RefObject<ConversationRowsPlace | null>,
  placed: PlacedPin[],
): PlacedPin | undefined {
  const [at, setAt] = useState(placed.length - 1);
  const read = useCallback(() => {
    const top = scroller.current?.scrollTop ?? 0;
    const startOf = ({ pin, row, folded }: PlacedPin) => {
      if (row === undefined) return -Infinity;
      const start = place.current?.startOf(row) ?? Infinity;
      return folded && start < top ? (place.current?.startOfEntry(pin.id) ?? start) : start;
    };
    setAt(pinAbove(placed.map(startOf), top));
  }, [scroller, place, placed]);
  useLayoutEffect(read, [read]);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.addEventListener("scroll", read, { passive: true });
    return () => el.removeEventListener("scroll", read);
  }, [scroller, read]);
  return placed[Math.min(at, placed.length - 1)];
}
