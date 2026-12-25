import { useLayoutEffect, useState, type RefObject } from "react";
import { useInterfaceZoom } from "../../interfaceZoom";

/** How wide the page in `pageRef` really is, in its own pixels, while that's
 *  less than the `width` picked for it; null while it has the room. */
export function useSqueezedWidth(pageRef: RefObject<HTMLElement | null>, width: number | null): number | null {
  const zoom = useInterfaceZoom((s) => s.zoom);
  const [real, setReal] = useState<number | null>(null);

  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page || width === null) {
      setReal(null);
      return;
    }
    const measure = () => {
      const now = Math.round(page.getBoundingClientRect().width * zoom);
      // Nothing is laid out while the tab is behind another.
      if (now > 0) setReal(now);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(page);
    return () => observer.disconnect();
  }, [pageRef, width, zoom]);

  // A page as wide as asked can still measure a pixel off when zoomed.
  return width !== null && real !== null && real < width - 1 ? real : null;
}
