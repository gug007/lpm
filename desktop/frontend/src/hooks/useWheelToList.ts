import { useCallback, type RefObject, type WheelEvent } from "react";

const LINE_PX = 16;
const SCROLLS = ".overflow-y-auto";

const hasRoom = (el: Element, down: boolean) =>
  down ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0;

/** Scrolls the list from a wheel turned over something laid on top of it, once
 *  nothing under the pointer has room left to scroll that way itself. */
export function useWheelToList(listRef: RefObject<HTMLElement | null>) {
  return useCallback(
    (e: WheelEvent<HTMLElement>) => {
      const list = listRef.current;
      if (!list || e.deltaY === 0) return;
      let inner = (e.target as Element).closest(SCROLLS);
      while (inner && e.currentTarget.contains(inner)) {
        if (hasRoom(inner, e.deltaY > 0)) return;
        inner = inner.parentElement?.closest(SCROLLS) ?? null;
      }
      list.scrollTop += e.deltaMode === 1 ? e.deltaY * LINE_PX : e.deltaY;
    },
    [listRef],
  );
}
