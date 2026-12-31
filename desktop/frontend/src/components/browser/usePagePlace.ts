import { useCallback, useEffect, useRef, type RefObject } from "react";
import { HideBrowser, SetBrowserBounds } from "../../../bridge/commands";
import { toWindowPoints } from "../../interfaceZoom";

interface PageBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PagePlace {
  /** The box the native page is laid over. */
  holeRef: RefObject<HTMLElement | null>;
  /** The pane around it. */
  areaRef: RefObject<HTMLElement | null>;
  opened: boolean;
  shown: boolean;
}

function boxOf(el: HTMLElement): PageBox {
  const { left, top, width, height } = el.getBoundingClientRect();
  return toWindowPoints({ x: left, y: top, w: width, h: height });
}

/** Keeps the tab's native page over its box while it's shown, and out of sight
 *  while it isn't. Returns the box to open the page in. */
export function usePagePlace(id: string, { holeRef, areaRef, opened, shown }: PagePlace): () => PageBox {
  const last = useRef<PageBox | null>(null);

  useEffect(() => {
    if (!opened) return; // lazy: no webview to place until the first navigation
    if (!shown) {
      HideBrowser(id);
      last.current = null; // force a reposition on re-show (it's parked offscreen)
      return;
    }
    let raf = 0;
    const sync = () => {
      const el = holeRef.current;
      if (!el) return;
      const rect = boxOf(el);
      const at = last.current;
      if (at && at.x === rect.x && at.y === rect.y && at.w === rect.w && at.h === rect.h) {
        return; // unchanged — skip the IPC (e.g. unrelated scrolling)
      }
      last.current = rect;
      SetBrowserBounds(id, rect.x, rect.y, rect.w, rect.h);
    };
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(sync);
    };
    schedule();
    const ro = new ResizeObserver(schedule);
    if (holeRef.current) ro.observe(holeRef.current);
    // A narrowed page keeps its size as the pane around it changes, but not its place.
    if (areaRef.current) ro.observe(areaRef.current);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true); // capture: any scroll container
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [opened, shown, id, holeRef, areaRef]);

  return useCallback(() => {
    last.current = holeRef.current ? boxOf(holeRef.current) : { x: 0, y: 0, w: 1, h: 1 };
    return last.current;
  }, [holeRef]);
}
