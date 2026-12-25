import { useLayoutEffect, useState, type RefObject } from "react";

export const PANE_HEADER = "data-pane-header";

// Whether the pane header `ref` sits in is at least `min` pixels wide. Measured
// rather than a container query: a container would trap the header's fixed menus.
export function useWideHeader(ref: RefObject<HTMLElement | null>, min: number): boolean {
  const [wide, setWide] = useState(false);
  useLayoutEffect(() => {
    const header = ref.current?.closest<HTMLElement>(`[${PANE_HEADER}]`);
    if (!header) return;
    const measure = () => setWide(header.clientWidth >= min);
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(header);
    return () => sizes.disconnect();
  }, [ref, min]);
  return wide;
}
