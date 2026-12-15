import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useDismissOnEscape } from "../../hooks/useDismissOnEscape";
import type { HoverPopup } from "../../hooks/useHoverPopup";
import { useTerminalTheme } from "../../hooks/useTerminalTheme";
import { placePopup } from "../ZonePopup";
import { ConversationViewSwitch } from "./ConversationViewSwitch";

interface ConversationViewsPopupProps {
  anchorRef: RefObject<HTMLElement | null>;
  /** Opened with the keyboard: the view picked takes it, and losing it closes the popup. */
  focused: boolean;
  hover: HoverPopup["panel"];
  onClose: () => void;
  onEscape: () => void;
}

// The chat's views, hung under the tab strip's Terminal and Chat buttons.
export function ConversationViewsPopup({ anchorRef, focused, hover, onClose, onEscape }: ConversationViewsPopupProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<CSSProperties>({ left: 0, top: 0, visibility: "hidden" });
  const { themeStyle } = useTerminalTheme();
  useLayoutEffect(() => {
    const anchor = anchorRef.current?.getBoundingClientRect();
    const panel = ref.current;
    if (!anchor || !panel) return;
    setPlace(placePopup(anchor, panel.offsetWidth, "below", { width: window.innerWidth, height: window.innerHeight }));
  }, [anchorRef]);
  const placed = place.visibility === undefined;
  useLayoutEffect(() => {
    if (placed && focused) ref.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }, [placed, focused]);
  useDismissOnEscape(true, onEscape);
  return createPortal(
    <div
      ref={ref}
      {...hover}
      // The keyboard stays in the composer when a view is clicked.
      onMouseDown={(event) => event.preventDefault()}
      onBlur={(event) => {
        if (focused && !event.currentTarget.contains(event.relatedTarget)) onClose();
      }}
      style={{ ...themeStyle, ...place }}
      className="terminal-surface conversation-surface tooltip-in fixed z-[45]"
    >
      <ConversationViewSwitch />
    </div>,
    document.body,
  );
}
