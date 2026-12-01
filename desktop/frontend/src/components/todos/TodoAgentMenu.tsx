import type { ReactNode, RefObject } from "react";
import { createPortal } from "react-dom";
import { useAnchoredPanel } from "../../hooks/useAnchoredPanel";
import { useDismissOnEscape } from "../../hooks/useDismissOnEscape";
import { useOverlay } from "../../store/overlay";
import { AI_CLI_OPTIONS } from "../../types";
import { AgentGlyph } from "../terminal/AgentGlyph";
import { ContextMenuItem } from "../ui/ContextMenuItem";
import { MENU_PANEL_CLASS } from "../ui/ContextMenuShell";

interface TodoAgentMenuProps {
  open: boolean;
  onClose: () => void;
  // The agent shown as picked: the one Run starts.
  current: string;
  onPick: (agent: string) => void;
  // Rows under the agents, such as running it in a duplicate.
  children?: ReactNode;
  // What the menu opens under; it lines up with this element's right edge.
  anchor: (ref: RefObject<HTMLDivElement | null>) => ReactNode;
}

const WIDTH = 230;

// The agents a to-do can run with, under the button that opens it.
export function TodoAgentMenu({ open, onClose, current, onPick, children, anchor }: TodoAgentMenuProps) {
  const { triggerRef, panelRef, style } = useAnchoredPanel<HTMLDivElement, HTMLDivElement>({
    open,
    onClose,
    width: WIDTH,
    flip: true,
  });
  useOverlay(open);
  useDismissOnEscape(open, onClose);

  return (
    <>
      {anchor(triggerRef)}
      {open &&
        style &&
        createPortal(
          <div ref={panelRef} role="menu" style={style} className={`z-[80] ${MENU_PANEL_CLASS}`}>
            <div className="px-3 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Run with
            </div>
            {AI_CLI_OPTIONS.map((o) => (
              <ContextMenuItem
                key={o.value}
                label={o.label}
                icon={<AgentGlyph agent={o.value} size={13} />}
                checked={o.value === current}
                trailing={
                  o.value === current ? <span className="text-[10px] text-[var(--text-muted)]">last used</span> : undefined
                }
                onClick={() => onPick(o.value)}
              />
            ))}
            {children && <div className="my-1 h-px bg-[var(--border)]" />}
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
