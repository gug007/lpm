import { useLayoutEffect, useState, type RefObject } from "react";
import { useInterfaceZoom } from "../../interfaceZoom";

/** How much smaller the page in `pageRef` is drawn, below 1, for the `width`
 *  picked for it to fit its pane; null while it has the room. */
export function usePageFit(pageRef: RefObject<HTMLElement | null>, width: number | null): number | null {
  const zoom = useInterfaceZoom((s) => s.zoom);
  const [room, setRoom] = useState<number | null>(null);

  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page || width === null) {
      setRoom(null);
      return;
    }
    const measure = () => {
      const now = page.getBoundingClientRect().width * zoom;
      // Nothing is laid out while the tab is behind another.
      if (now > 0) setRoom(now);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(page);
    return () => observer.disconnect();
  }, [pageRef, width, zoom]);

  // A page as wide as asked can still measure a pixel off when zoomed.
  return width !== null && room !== null && Math.round(room) < width - 1 ? room / width : null;
}
