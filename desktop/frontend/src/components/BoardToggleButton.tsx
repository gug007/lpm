import type { CSSProperties } from "react";
import { LayoutGrid } from "lucide-react";
import { toggleBoard } from "../boardChat";
import { chordLabel } from "../keys";
import { useAppStore } from "../store/app";
import { BOARD_CHORD } from "./board/useBoardKeys";
import { Kbd } from "./ui/Kbd";
import { Tooltip } from "./ui/Tooltip";

/** Beside the sidebar's own toggle: every agent at work as cards, or back. */
export function BoardToggleButton() {
  const on = useAppStore((s) => s.view === "board");
  return (
    <Tooltip
      side="bottom"
      delay={500}
      content={
        <span className="flex items-center gap-2">
          {on ? "Close the board" : "Board: every agent at work as a card"}
          <Kbd>{chordLabel(BOARD_CHORD)}</Kbd>
        </span>
      }
    >
      <button
        type="button"
        onClick={toggleBoard}
        style={{ "--app-draggable": "no-drag" } as CSSProperties}
        aria-pressed={on}
        aria-label={on ? "Close the board" : "Show the board"}
        className={`flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${
          on ? "bg-[var(--bg-active)] text-[var(--text-primary)]" : "text-[var(--text-muted)]"
        }`}
      >
        <LayoutGrid size={16} strokeWidth={1.6} />
      </button>
    </Tooltip>
  );
}
