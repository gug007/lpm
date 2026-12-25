import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { MODAL_MARGIN, type ModalDrag } from "./useModalDrag";
import { useEventListener } from "./useEventListener";

interface Held {
  // Where the box's top edge sits before any drag offset.
  top: number;
  viewport: number;
}

export interface HeldTop {
  style?: CSSProperties;
  hold: () => void;
}

// Keeps a centered dialog's top edge where it is from the first press or key in
// it, so what the dialog gains goes below and nothing moves from under the
// pointer. Until then it stays centered, as what it loads on opening changes its
// height. `--modal-room` is how tall it can grow before it meets the window's
// edge, for the dialog's own max height.
export function useHeldTop(
  contentRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  { offset, dragging }: Pick<ModalDrag, "offset" | "dragging">,
): HeldTop {
  const [held, setHeld] = useState<Held | null>(null);
  const offsetRef = useRef(offset);
  offsetRef.current = offset;
  // The offset the box last rested at, so it keeps its height while it's dragged.
  const rested = useRef(0);
  if (!dragging) rested.current = offset.y;

  useEffect(() => setHeld(null), [enabled]);

  const hold = useCallback(() => {
    const el = contentRef.current;
    if (!enabled || !el) return;
    const top = el.getBoundingClientRect().top - offsetRef.current.y;
    setHeld((cur) => cur ?? { top, viewport: window.innerHeight });
  }, [enabled, contentRef]);

  useEventListener(
    "resize",
    () => {
      const el = contentRef.current;
      if (!el) return;
      const viewport = window.innerHeight;
      const { top, height } = el.getBoundingClientRect();
      // A dragged box is brought back in view by its offset (useModalDrag).
      const dragged = offsetRef.current.x !== 0 || offsetRef.current.y !== 0;
      const fits = Math.max(MODAL_MARGIN, Math.min(top, viewport - MODAL_MARGIN - height));
      setHeld((cur) => cur && { top: dragged ? cur.top : fits, viewport });
    },
    window,
    enabled && held !== null,
  );

  if (!enabled || !held) return { hold };
  const room = held.viewport - MODAL_MARGIN - held.top - rested.current;
  return {
    hold,
    style: { alignSelf: "flex-start", marginTop: held.top, "--modal-room": `${room}px` } as CSSProperties,
  };
}
