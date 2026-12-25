import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

/** The style of a panel placed by `place`, kept right while the window is resized. */
export function usePanelStyle(open: boolean, place: () => CSSProperties | null): CSSProperties | null {
  const [style, setStyle] = useState<CSSProperties | null>(null);
  const placeRef = useRef(place);
  placeRef.current = place;

  useLayoutEffect(() => {
    if (!open) {
      setStyle(null);
      return;
    }
    const update = () => setStyle(placeRef.current());
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [open]);

  return style;
}
