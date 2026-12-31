import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { ChevronRightIcon } from "../icons";
import { ContextMenuItem } from "./ContextMenuItem";
import { MENU_PANEL_CLASS } from "./ContextMenuShell";
import { inMenuField, menuRows } from "./menuArrowKeys";
import { SubmenuCoordinator, useSubmenuDisclosure } from "./submenuCoordinator";
import { SUBMENU_VIEWPORT_MARGIN, useSubmenuPlacement } from "./useSubmenuPlacement";

interface ContextMenuSubmenuProps {
  label: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  // Said at the row's end, before its arrow.
  note?: ReactNode;
  // When set, clicking the row runs this instead of opening the submenu (the
  // submenu still opens on hover) — e.g. "Open with" launches the default app.
  onActivate?: () => void;
  children: ReactNode;
}

// The panel is a child of the row wrapper: one mouseleave governs both
// and their adjacent edges leave no hover gap. By keyboard, → or Return on the
// row opens it on its first row, and ← or Escape in it goes back to the row.
export function ContextMenuSubmenu({ label, icon, disabled, note, onActivate, children }: ContextMenuSubmenuProps) {
  const { open, openNow, closeNow, scheduleClose } = useSubmenuDisclosure(disabled);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const placement = useSubmenuPlacement(wrapperRef, panelRef, open);
  const enterOnOpen = useRef(false);

  const enter = () => menuRows(panelRef.current)[0]?.focus();
  useLayoutEffect(() => {
    if (open && enterOnOpen.current) enter();
    enterOnOpen.current = false;
  }, [open]);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    if (panelRef.current?.contains(e.target as Node)) {
      if (e.key !== "Escape" && (e.key !== "ArrowLeft" || inMenuField(e.target))) return;
      closeNow();
      menuRows(wrapperRef.current)[0]?.focus();
    } else if (e.key === "ArrowRight" || (e.key === "Enter" && !onActivate)) {
      if (open) {
        enter();
      } else {
        enterOnOpen.current = true;
        openNow();
      }
    } else {
      return;
    }
    // The menu around it would take the same key: Escape closes all of it.
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      ref={wrapperRef}
      className="relative"
      onMouseEnter={openNow}
      onMouseLeave={scheduleClose}
      onKeyDown={onKeyDown}
    >
      <ContextMenuItem
        label={label}
        icon={icon}
        trailing={
          note ? (
            <span className="flex items-center gap-1.5">
              {note}
              <ChevronRightIcon />
            </span>
          ) : (
            <ChevronRightIcon />
          )
        }
        disabled={disabled}
        expanded={open}
        onClick={onActivate ?? openNow}
      />
      {open && (
        <div
          ref={panelRef}
          data-submenu=""
          className={`absolute z-50 min-w-[120px] ${MENU_PANEL_CLASS}`}
          style={{
            top: placement.shiftY,
            ...(placement.scrolls
              ? { overflowY: "auto" as const, maxHeight: `calc(100vh - ${2 * SUBMENU_VIEWPORT_MARGIN}px)` }
              : {}),
            ...(placement.side === "right" ? { left: "100%" } : { right: "100%" }),
          }}
        >
          <SubmenuCoordinator>{children}</SubmenuCoordinator>
        </div>
      )}
    </div>
  );
}
