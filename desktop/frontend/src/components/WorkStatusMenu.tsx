import { useEffect, useRef } from "react";
import { ContextMenuShell } from "./ui/ContextMenuShell";
import { WorkStatusMenuItems, type WorkStatusMenuItemsProps } from "./WorkStatusMenuItems";

interface WorkStatusMenuProps extends WorkStatusMenuItemsProps {
  // The project's sidebar row, when it is on screen.
  anchor: HTMLElement | null;
  projectLabel: string;
}

const TOP_OFFSET = 64;
const HALF_WIDTH = 100;

/** The Status menu on its own, as its key opens it: beside the project's row,
 *  or at the top of the window when the sidebar doesn't show it. */
export function WorkStatusMenu({ anchor, projectLabel, ...items }: WorkStatusMenuProps) {
  const body = useRef<HTMLDivElement>(null);
  // Opened from the keyboard, so the arrow keys and Enter work on it at once.
  useEffect(() => {
    body.current?.querySelector<HTMLButtonElement>("button:not([data-menu-aux])")?.focus();
  }, []);
  const place = anchor
    ? { anchor, side: "right" as const }
    : { x: Math.max(0, window.innerWidth / 2 - HALF_WIDTH), y: TOP_OFFSET };
  return (
    <ContextMenuShell {...place} minWidth={200} onClose={items.onClose}>
      <div className="truncate px-3 pb-1 pt-0.5 text-[10px] font-medium text-[var(--text-muted)]">
        Status · {projectLabel}
      </div>
      <div ref={body}>
        <WorkStatusMenuItems {...items} />
      </div>
    </ContextMenuShell>
  );
}
