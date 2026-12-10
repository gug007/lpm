import type { CSSProperties } from "react";
import { LayoutGrid } from "lucide-react";
import { toggleBoard } from "../boardChat";
import { useAppStore } from "../store/app";

/** Beside the sidebar's own toggle: every agent at work as cards, or back. */
export function BoardToggleButton() {
  const on = useAppStore((s) => s.view === "board");
  return (
    <button
      type="button"
      onClick={toggleBoard}
      style={{ "--app-draggable": "no-drag" } as CSSProperties}
      aria-pressed={on}
      aria-label={on ? "Close the board" : "Show the board"}
      title={on ? "Close the board" : "Board: every agent at work as a card"}
      className={`flex h-5 w-5 items-center justify-center rounded transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${
        on ? "bg-[var(--bg-active)] text-[var(--text-primary)]" : "text-[var(--text-muted)]"
      }`}
    >
      <LayoutGrid size={13} strokeWidth={1.8} />
    </button>
  );
}
