import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { isImeComposing } from "../../../imeComposing";
import { ChevronDownIcon } from "../../icons";
import { stepMenuFocus } from "../../ui/menuArrowKeys";

const EDGE = 12;

interface Place {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  width?: number;
  maxHeight: number;
}

type Variant = "row" | "pill" | "field";

const PILL_TONES = {
  normal:
    "border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
  warn: "border-[var(--accent-amber)]/50 text-[var(--accent-amber-text)]",
};

function samePlace(a: Place, b: Place): boolean {
  return (
    a.top === b.top &&
    a.bottom === b.bottom &&
    a.left === b.left &&
    a.right === b.right &&
    a.width === b.width &&
    a.maxHeight === b.maxHeight
  );
}

function triggerClass(variant: Variant, tone: keyof typeof PILL_TONES, open: boolean): string {
  if (variant === "field") {
    return `flex w-full items-center justify-between gap-2 rounded-xl border bg-[var(--bg-secondary)] px-3 py-2.5 text-left text-sm text-[var(--text-primary)] transition-colors ${
      open ? "border-[var(--accent-cyan)]" : "border-[var(--border)] hover:bg-[var(--bg-hover)]"
    }`;
  }
  if (variant === "pill") {
    return `flex min-w-0 max-w-[280px] items-center gap-1.5 rounded-lg border py-1.5 pl-2.5 pr-1.5 text-[12.5px] transition-colors hover:bg-[var(--bg-hover)] ${
      open ? "bg-[var(--bg-hover)]" : "bg-[var(--bg-secondary)]/40"
    } ${PILL_TONES[tone]}`;
  }
  return `-mr-1.5 flex max-w-[300px] items-center gap-1 rounded-md py-1 pl-2 pr-1.5 text-[13px] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${
    open ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
  }`;
}

// The shell every row picker shares: a quiet right-aligned trigger showing the
// current value, opening an anchored menu. The "pill" variant is a standalone
// bordered button with an icon whose menu hangs from its left edge, and "field"
// a box as wide as its row, with a menu of that width. The menu is portaled with
// fixed positioning so it's never clipped by the modal's scroll container, and
// re-anchors on scroll/resize.
export function RowMenu({
  label,
  menuClassName,
  variant = "row",
  icon,
  tone = "normal",
  ariaLabel,
  startOpen = false,
  startFocused = false,
  tallest = 320,
  children,
}: {
  label: string;
  menuClassName: string;
  variant?: Variant;
  icon?: ReactNode;
  tone?: keyof typeof PILL_TONES;
  ariaLabel?: string;
  // Opens by itself, scrolled into view, once this turns true, and again each
  // time a count goes up.
  startOpen?: boolean | number;
  // Takes the focus once it's there, closed.
  startFocused?: boolean;
  // The most height the menu takes, where the window has it.
  tallest?: number;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<Place | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Open downward when there's room, otherwise flip above the trigger; either
  // way cap the menu to the space actually available so it never runs off the
  // window (it scrolls internally instead).
  const reposition = () => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const side =
      variant === "row"
        ? { right: window.innerWidth - r.right }
        : variant === "field"
          ? { left: r.left, width: r.width }
          : { left: Math.max(EDGE, Math.min(r.left, window.innerWidth - EDGE - (menuRef.current?.offsetWidth ?? 0))) };
    const below = window.innerHeight - r.bottom - 18;
    const above = r.top - 18;
    const next: Place =
      below >= 200 || below >= above
        ? { top: r.bottom + 6, ...side, maxHeight: Math.min(tallest, below) }
        : { bottom: window.innerHeight - r.top + 6, ...side, maxHeight: Math.min(tallest, above) };
    setPos((prev) => (prev && samePlace(prev, next) ? prev : next));
  };

  const close = () => {
    if (menuRef.current?.contains(document.activeElement)) btnRef.current?.focus();
    setOpen(false);
  };

  useEffect(() => {
    if (!startOpen) return;
    btnRef.current?.scrollIntoView({ block: "center" });
    btnRef.current?.focus({ preventScroll: true });
    setOpen(true);
  }, [startOpen]);

  // After the dialog around it has taken the focus for itself.
  useEffect(() => {
    if (!startFocused) return;
    const timer = setTimeout(() => btnRef.current?.focus(), 50);
    return () => clearTimeout(timer);
  }, [startFocused]);

  // Each redraw, since a pick can move the trigger, and the menu's own width,
  // which keeps a wide one inside the window, is only known once it's there.
  useLayoutEffect(() => {
    if (open) reposition();
  });

  useLayoutEffect(() => {
    if (!open) return;
    const onScroll = () => reposition();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!btnRef.current?.contains(t) && !menuRef.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      }
    };
    document.addEventListener("mousedown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
      document.removeEventListener("mousedown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  // Up and Down walk the menu's rows, from the trigger or from its search field.
  const onArrows = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (!open || e.defaultPrevented || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    if (isImeComposing(e)) return;
    if (stepMenuFocus(menuRef.current, e.key === "ArrowDown" ? 1 : -1)) e.preventDefault();
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onArrows}
        aria-label={ariaLabel}
        aria-expanded={open}
        className={triggerClass(variant, tone, open)}
      >
        {icon && <span className={`shrink-0 ${tone === "warn" ? "" : "text-[var(--text-muted)]"}`}>{icon}</span>}
        <span className="truncate">{label}</span>
        <span
          className={`shrink-0 transition-transform ${
            variant === "field" ? "text-[var(--text-secondary)]" : "scale-75 text-[var(--text-muted)]"
          } ${open ? "rotate-180" : ""}`}
        >
          <ChevronDownIcon />
        </span>
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={menuRef}
            onKeyDown={onArrows}
            style={{
              top: pos.top,
              bottom: pos.bottom,
              left: pos.left,
              right: pos.right,
              width: pos.width,
              maxHeight: pos.maxHeight,
            }}
            className={`fixed z-[80] rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] shadow-2xl ${menuClassName}`}
          >
            {children(close)}
          </div>,
          document.body,
        )}
    </>
  );
}
