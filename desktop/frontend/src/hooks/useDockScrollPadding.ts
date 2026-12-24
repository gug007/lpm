import { useLayoutEffect, type RefObject } from "react";
import type { ListEnd } from "../sidebarAskDock";

/** Keeps a row scrolled into view clear of the dock covering that end of the
 *  list. */
export function useDockScrollPadding(
  listRef: RefObject<HTMLElement | null>,
  dockRef: RefObject<HTMLElement | null>,
  end: ListEnd,
) {
  useLayoutEffect(() => {
    const list = listRef.current;
    const dock = dockRef.current;
    if (!list || !dock) return;
    const side = end === "above" ? "scrollPaddingTop" : "scrollPaddingBottom";
    const fit = () => {
      list.style[side] = `${dock.offsetHeight}px`;
    };
    fit();
    const resize = new ResizeObserver(fit);
    resize.observe(dock);
    return () => {
      resize.disconnect();
      list.style[side] = "";
    };
  }, [listRef, dockRef, end]);
}
