import { useLayoutEffect, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { createPortal, flushSync } from "react-dom";
import { useEventListener } from "../../hooks/useEventListener";
import { useOverlay } from "../../store/overlay";
import { askInFullPlace, type AskInFullPlace } from "./askInFullPlace";

interface AskInFullPanelProps {
  /** The sidebar card the question is from. */
  card: HTMLElement;
  onClose: () => void;
  children: ReactNode;
}

// Portaled, but React still hands its events to the row it was opened from.
const stop = (e: SyntheticEvent) => e.stopPropagation();
const inDialog = (el: Element | null) => !!el?.closest?.("[data-modal-overlay]");

/** Floats a sidebar question beside its card, over the tab on screen. It stays
 *  where it opened while the list scrolls, and grows with what it shows. Esc
 *  and a click anywhere else close it, but not one on its card or in a file
 *  opened from it. */
export function AskInFullPanel({ card, onClose, children }: AskInFullPanelProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [cameFrom] = useState(() => document.activeElement);
  const [top] = useState(() => card.getBoundingClientRect().top);
  const placeFor = (height: number): AskInFullPlace => {
    const edge = (card.closest("aside") ?? card).getBoundingClientRect().right;
    return askInFullPlace(top, edge, height, { width: window.innerWidth, height: window.innerHeight });
  };
  // As wide as it will be from the start: its height is measured at that width.
  const [place, setPlace] = useState(() => placeFor(0));
  useOverlay();

  const seat = () => {
    const el = ref.current;
    if (!el) return;
    const next = placeFor(el.offsetHeight);
    setPlace((now) => (now.top === next.top && now.left === next.left && now.width === next.width ? now : next));
  };
  useLayoutEffect(() => {
    seat();
    // Moved in the frame it grows in, or it would hang out of the window for one.
    const observer = new ResizeObserver(() => flushSync(seat));
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card]);
  useEventListener("resize", seat);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && !el.contains(document.activeElement)) {
      (el.querySelector("input") ?? el.querySelector("section"))?.focus({ preventScroll: true });
    }
    return () => {
      const held = document.activeElement;
      const ours = !held || held === document.body || !!el?.contains(held);
      if (ours && cameFrom instanceof HTMLElement && cameFrom.isConnected) cameFrom.focus({ preventScroll: true });
    };
  }, [cameFrom]);

  useEventListener(
    "mousedown",
    (e) => {
      const at = e.target as Element;
      if (!ref.current?.contains(at) && !card.contains(at) && !inDialog(at)) onClose();
    },
    document,
  );
  useEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("[data-modal-overlay]")) return;
      const at = e.target as Element;
      // One typed in a terminal is the agent's.
      if (at !== document.body && !ref.current?.contains(at) && !card.contains(at)) return;
      e.preventDefault();
      onClose();
    },
    document,
  );

  return createPortal(
    <div
      ref={ref}
      onClick={stop}
      onDoubleClick={stop}
      onPointerDown={stop}
      onContextMenu={stop}
      onWheel={stop}
      style={place}
      className="menu-pop fixed z-40 flex max-h-[calc(100vh-16px)] flex-col rounded-[14px] bg-[var(--bg-primary)] text-left shadow-2xl [--terminal-bg:var(--bg-primary)]"
    >
      {children}
    </div>,
    document.body,
  );
}
