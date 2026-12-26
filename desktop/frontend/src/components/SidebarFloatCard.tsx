import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { besideRow } from "../besideRow";
import { useDismissOnEscape } from "../hooks/useDismissOnEscape";

interface SidebarFloatCardProps {
  anchorRef: RefObject<HTMLElement | null>;
  // Beside what the anchor sits in, by selector, rather than beside the anchor
  // itself.
  beside?: string;
  width: number;
  // Measured again when it changes, as the card's height may have.
  measureKey: unknown;
  ariaLabel: string;
  className?: string;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onClose: () => void;
  children: ReactNode;
}

// The panel a sidebar row's detail opens beside it on hover, level with it and
// kept inside the window. Escape closes it.
export function SidebarFloatCard(props: SidebarFloatCardProps) {
  const { anchorRef, beside, width, measureKey, ariaLabel, className = "", onClose, children } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const panel = ref.current;
    if (!anchor || !panel) return;
    const next = (beside && anchor.closest(beside)) || anchor;
    setPos(besideRow(next.getBoundingClientRect(), width, panel.offsetHeight, anchor.getBoundingClientRect().top - 10));
  }, [anchorRef, beside, width, measureKey]);

  useDismissOnEscape(true, onClose);

  // Portaled, but React still bubbles its events to the row it belongs to.
  const stop = (e: SyntheticEvent) => e.stopPropagation();

  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={ariaLabel}
      onPointerEnter={props.onPointerEnter}
      onPointerLeave={props.onPointerLeave}
      onClick={stop}
      onDoubleClick={stop}
      onPointerDown={stop}
      onMouseDown={stop}
      onContextMenu={stop}
      style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, width, visibility: pos ? "visible" : "hidden" }}
      className={`tooltip-in fixed z-[9999] flex flex-col rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] text-left shadow-[0_1px_3px_rgba(0,0,0,0.12),0_12px_32px_rgba(0,0,0,0.24)] ${className}`}
    >
      {children}
    </div>,
    document.body,
  );
}
