import { useState, useRef, useCallback, useEffect, useLayoutEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useOverlayStore } from "../../store/overlay";

type Side = "top" | "bottom" | "right" | "left";

interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  side?: Side;
  align?: "start" | "center" | "end";
  wide?: boolean;
  // A wide card's limit, for one that needs more than the default 340px.
  maxWidth?: number;
  // A wide card that pads itself, so a band of its own can run edge to edge.
  flush?: boolean;
  // An arrow from the card to the middle of its trigger, in the color of the
  // part of the card it grows out of.
  arrow?: string;
  // Wrap long content instead of keeping one nowrap line, clamped to this many
  // lines (overflow ellipsized).
  maxLines?: number;
  // Hover dwell before the tooltip appears, in ms. Default 0 shows it immediately.
  delay?: number;
  // Default "inline-flex" hugs the child; pass "flex w-full" for full-width triggers.
  triggerClassName?: string;
  // Keeps the tooltip down, e.g. while the trigger's own menu is open under it.
  disabled?: boolean;
  // A card with its own buttons: it takes the pointer, and stays up while the
  // pointer moves from the trigger onto it.
  interactive?: boolean;
  // An interactive card whose buttons each finish the job: a click on one
  // takes it down, except inside `data-keeps-card`, for choices made first.
  dismissOnClick?: boolean;
  // Above or below the trigger, whichever the card fits on when `side` has no
  // room for it. Not with `arrow`, which stays on `side`.
  flip?: boolean;
}

const GAP = 8;
const EDGE_MARGIN = 8;
// How long an interactive card waits for the pointer to cross the gap to it.
const LEAVE_GRACE_MS = 200;
const ARROW_SIZE = 10;
// Half the square, plus the card's border it is placed inside of.
const ARROW_OFFSET = ARROW_SIZE / 2 + 1;
// Keeps the arrow off the card's rounded corners.
const ARROW_INSET = 18;
// The arrow is a square turned 45° on the card's edge that faces the trigger,
// bordered on the two sides that stick out.
const ARROW: Record<Side, { edge: Side; borders: string }> = {
  top: { edge: "bottom", borders: "border-b border-r" },
  bottom: { edge: "top", borders: "border-l border-t" },
  right: { edge: "left", borders: "border-b border-l" },
  left: { edge: "right", borders: "border-r border-t" },
};

const finishes = (clicked: Element) => clicked.closest("button, a")?.closest("[data-keeps-card]") === null;

export function Tooltip({ content, children, side = "top", align = "center", wide = false, maxWidth, flush = false, arrow, maxLines, delay = 0, triggerClassName = "inline-flex", disabled = false, interactive = false, dismissOnClick = false, flip = false }: TooltipProps) {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLSpanElement>(null);
  const showTimer = useRef<number | null>(null);
  const hideTimer = useRef<number | null>(null);
  const [visible, setVisible] = useState(false);
  // arrowAt: how far along the card's edge the middle of the trigger is.
  const [pos, setPos] = useState<{ top: number; left: number; arrowAt: number; width: number } | null>(null);
  const sideways = side === "right" || side === "left";
  // A trigger whose own popover or menu is open (aria-expanded) keeps its
  // tooltip down, so the tooltip can't cover what the click just opened.
  const [expanded, setExpanded] = useState(false);
  const suppressed = disabled || expanded;

  useEffect(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const read = () => setExpanded(trigger.querySelector('[aria-expanded="true"]') !== null);
    read();
    const observer = new MutationObserver(read);
    observer.observe(trigger, { attributes: true, attributeFilter: ["aria-expanded"], subtree: true });
    return () => observer.disconnect();
  }, []);

  const clearShowTimer = useCallback(() => {
    if (showTimer.current !== null) {
      clearTimeout(showTimer.current);
      showTimer.current = null;
    }
  }, []);

  const clearHideTimer = useCallback(() => {
    if (hideTimer.current !== null) {
      clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  }, []);

  // Reveal after the dwell delay (or immediately when delay is 0); leaving the
  // trigger before it elapses cancels the pending show.
  const show = useCallback(() => {
    clearHideTimer();
    if (suppressed) return;
    if (delay <= 0) {
      setVisible(true);
      return;
    }
    clearShowTimer();
    showTimer.current = window.setTimeout(() => {
      showTimer.current = null;
      setVisible(true);
    }, delay);
  }, [delay, clearShowTimer, clearHideTimer, suppressed]);

  const hide = useCallback(() => {
    clearShowTimer();
    clearHideTimer();
    setVisible(false);
  }, [clearShowTimer, clearHideTimer]);

  // Leaving the trigger (or an interactive card) hides it, after a moment for
  // an interactive card so the pointer can reach it.
  const leave = useCallback(() => {
    if (!interactive) return hide();
    clearShowTimer();
    clearHideTimer();
    hideTimer.current = window.setTimeout(() => {
      hideTimer.current = null;
      setVisible(false);
    }, LEAVE_GRACE_MS);
  }, [interactive, hide, clearShowTimer, clearHideTimer]);

  // Drop pending timers if the trigger unmounts.
  useEffect(() => () => {
    clearShowTimer();
    clearHideTimer();
  }, [clearShowTimer, clearHideTimer]);

  useEffect(() => {
    if (suppressed) hide();
  }, [suppressed, hide]);

  // A dialog or menu opening takes the card down: the pointer may still be on
  // it (a card's own button opened it), so it would cover what just opened.
  useEffect(() => {
    if (!visible) return;
    return useOverlayStore.subscribe((s, prev) => {
      if (s.count > prev.count) hide();
    });
  }, [visible, hide]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const tooltip = tooltipRef.current;
    if (!trigger || !tooltip) return;

    const tr = trigger.getBoundingClientRect();
    const tt = tooltip.getBoundingClientRect();

    let top: number;
    let left: number;

    if (sideways) {
      left = side === "right" ? tr.right + GAP : tr.left - tt.width - GAP;
      top =
        align === "start" ? tr.top
        : align === "end" ? tr.bottom - tt.height
        : tr.top + tr.height / 2 - tt.height / 2;
    } else {
      const above = tr.top - tt.height - GAP;
      const below = tr.bottom + GAP;
      const fitsAbove = above >= EDGE_MARGIN;
      const fitsBelow = below + tt.height <= window.innerHeight - EDGE_MARGIN;
      top = side === "top" ? (flip && !fitsAbove && fitsBelow ? below : above) : flip && !fitsBelow && fitsAbove ? above : below;
      left =
        align === "start" ? tr.left
        : align === "end" ? tr.right - tt.width
        : tr.left + tr.width / 2 - tt.width / 2;
    }

    if (left < EDGE_MARGIN) left = EDGE_MARGIN;
    if (left + tt.width > window.innerWidth - EDGE_MARGIN) left = window.innerWidth - EDGE_MARGIN - tt.width;
    if (top < EDGE_MARGIN) top = EDGE_MARGIN;
    if (top + tt.height > window.innerHeight - EDGE_MARGIN) top = window.innerHeight - EDGE_MARGIN - tt.height;

    const along = sideways ? tr.top + tr.height / 2 - top : tr.left + tr.width / 2 - left;
    const edge = sideways ? tt.height : tt.width;
    const arrowAt = Math.min(Math.max(along, ARROW_INSET), edge - ARROW_INSET);

    // A card under the pointer that only got taller or shorter stays put sideways,
    // so the button just pressed stays under the pointer, wherever its trigger went.
    const held = interactive && !arrow && tooltip.matches(":hover");
    setPos((p) => {
      if (held && p?.width === tt.width) left = p.left;
      const same = p && p.top === top && p.left === left && p.arrowAt === arrowAt && p.width === tt.width;
      return same ? p : { top, left, arrowAt, width: tt.width };
    });
  }, [side, align, sideways, flip, interactive, arrow]);

  // Placed before paint, then again whenever its content changes size while
  // it's up (a toggle that swaps a one-liner for a card): a top-placed tooltip
  // has to move to keep its bottom edge off the trigger.
  useLayoutEffect(() => {
    if (!visible) {
      setPos(null);
      return;
    }
    updatePosition();
    const tooltip = tooltipRef.current;
    if (!tooltip || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updatePosition);
    observer.observe(tooltip);
    return () => observer.disconnect();
  }, [visible, updatePosition]);

  // A scroll that carries the trigger off takes a hovered card down, since the
  // trigger has left the pointer; one shown for keyboard focus follows it.
  useEffect(() => {
    const trigger = triggerRef.current;
    if (!visible || !trigger) return;
    const at = trigger.getBoundingClientRect();
    const onScroll = () => {
      const now = trigger.getBoundingClientRect();
      if (now.top === at.top && now.left === at.left) return;
      const focused = document.activeElement;
      if (focused && trigger.contains(focused) && focused.matches(":focus-visible")) updatePosition();
      else hide();
    };
    window.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", onScroll, { capture: true });
  }, [visible, hide, updatePosition]);

  return (
    <>
      <span
        ref={triggerRef}
        className={triggerClassName}
        onMouseEnter={show}
        onMouseLeave={leave}
        // A right-click opens a context menu without moving the pointer off the
        // trigger, so the hover tooltip would otherwise stay up behind the menu.
        onContextMenu={hide}
        // Immediate (no dwell) on keyboard focus; :focus-visible keeps mouse
        // clicks from pinning the tooltip until blur.
        onFocus={(e) => {
          if (!suppressed && e.target.matches(":focus-visible")) setVisible(true);
        }}
        onBlur={(e) => {
          // Pressing a button on an interactive card moves focus off the trigger.
          if (interactive && tooltipRef.current?.matches(":hover")) return;
          if (!e.currentTarget.contains(e.relatedTarget)) hide();
        }}
      >
        {children}
      </span>
      {visible && createPortal(
        <span
          ref={tooltipRef}
          role={interactive ? undefined : "tooltip"}
          onMouseEnter={interactive ? clearHideTimer : undefined}
          onMouseLeave={interactive ? leave : undefined}
          onClick={dismissOnClick ? (e) => finishes(e.target as Element) && hide() : undefined}
          style={{
            top: pos?.top ?? 0,
            left: pos?.left ?? 0,
            visibility: pos ? "visible" : "hidden",
            ...(maxWidth ? { maxWidth } : {}),
            ...(maxLines && !wide
              ? {
                  display: "-webkit-box",
                  WebkitBoxOrient: "vertical" as const,
                  WebkitLineClamp: maxLines,
                  overflow: "hidden",
                }
              : {}),
          }}
          className={`tooltip-in ${interactive ? "pointer-events-auto" : "pointer-events-none"} fixed z-[9999] border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-primary)] shadow-[0_1px_3px_rgba(0,0,0,0.12),0_12px_32px_rgba(0,0,0,0.22)] ${
            wide
              ? `max-w-[340px] whitespace-normal text-[12px] leading-relaxed ${flush ? "rounded-[14px]" : "rounded-xl px-3.5 py-3"}`
              : maxLines
                ? "max-w-[260px] whitespace-normal break-words rounded-lg px-3 py-1.5 text-[12px] leading-snug"
                : "whitespace-nowrap rounded-lg px-3 py-1.5 text-[12px]"
          }`}
        >
          {/* Clipped to the card's corners inside its border; the arrow stays outside the clip. */}
          {wide && flush ? <span className="block overflow-hidden rounded-[13px]">{content}</span> : content}
          {arrow && pos && (
            <span
              aria-hidden
              style={{
                width: ARROW_SIZE,
                height: ARROW_SIZE,
                [ARROW[side].edge]: -ARROW_OFFSET,
                [sideways ? "top" : "left"]: pos.arrowAt - ARROW_OFFSET,
                background: arrow,
              }}
              className={`absolute rotate-45 border-[var(--border)] ${ARROW[side].borders}`}
            />
          )}
        </span>,
        document.body,
      )}
    </>
  );
}
