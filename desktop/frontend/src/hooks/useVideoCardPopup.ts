import { useEffect, type RefObject } from "react";
import { useHoverPopup, type HoverPopup } from "./useHoverPopup";

// Half a row, and a little.
const ROW_REACH = 16;

// The one card open, so going down a column of marks swaps cards rather than
// stacking them.
let hideOpen: (() => void) | null = null;

/** The hover card of a sidebar video mark. The way to the card leads along the
 *  mark's row, so the card waits for a pointer that keeps moving there. */
export function useVideoCardPopup(markRef: RefObject<HTMLElement | null>): HoverPopup {
  const popup = useHoverPopup(markRef);
  const { open, hide, trigger } = popup;

  useEffect(() => {
    if (!open) return;
    hideOpen?.();
    hideOpen = hide;
    const onMove = (e: PointerEvent) => {
      const mark = markRef.current;
      const target = e.target as Node;
      if (!mark || mark.contains(target) || !mark.closest("aside")?.contains(target)) return;
      const { top, height } = mark.getBoundingClientRect();
      if (Math.abs(e.clientY - top - height / 2) <= ROW_REACH) trigger.onPointerLeave();
    };
    document.addEventListener("pointermove", onMove);
    return () => {
      document.removeEventListener("pointermove", onMove);
      if (hideOpen === hide) hideOpen = null;
    };
  }, [open, hide, trigger, markRef]);

  return popup;
}
