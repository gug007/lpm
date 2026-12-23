import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { besideRow } from "../besideRow";
import { useDismissOnEscape } from "../hooks/useDismissOnEscape";

const WIDTH = 300;

interface SidebarRowCardProps {
  anchorRef: RefObject<HTMLElement | null>;
  // Beside the whole row rather than beside the anchor itself.
  besideItsRow?: boolean;
  // Measured again when it changes, as the card's height may have.
  measureKey: unknown;
  ariaLabel: string;
  projectLabel: string;
  meta?: ReactNode;
  action?: { label: string; run: () => void };
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  onClose: () => void;
  children: ReactNode;
}

// A card floating beside a sidebar row's detail on hover: the project's name,
// maybe one action at the right of its header, and what it lists.
export function SidebarRowCard(props: SidebarRowCardProps) {
  const { anchorRef, besideItsRow, measureKey, ariaLabel, projectLabel, meta, action, onClose, children } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const panel = ref.current;
    if (!anchor || !panel) return;
    const beside = besideItsRow ? (anchor.closest("[data-project-row]") ?? anchor) : anchor;
    setPos(besideRow(beside.getBoundingClientRect(), WIDTH, panel.offsetHeight, anchor.getBoundingClientRect().top - 10));
  }, [anchorRef, besideItsRow, measureKey]);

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
      style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, width: WIDTH, visibility: pos ? "visible" : "hidden" }}
      className="tooltip-in fixed z-[9999] flex flex-col rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] py-2 text-left shadow-[0_1px_3px_rgba(0,0,0,0.12),0_12px_32px_rgba(0,0,0,0.24)]"
    >
      <div className="flex items-baseline gap-2 px-3 pb-1.5">
        <span className="min-w-0 truncate text-[12px] font-semibold text-[var(--text-primary)]">{projectLabel}</span>
        {meta}
        {action && (
          <button
            type="button"
            onClick={() => {
              onClose();
              action.run();
            }}
            className="ml-auto shrink-0 text-[11px] text-[var(--accent-blue)] hover:underline"
          >
            {action.label}
          </button>
        )}
      </div>
      {children}
    </div>,
    document.body,
  );
}
