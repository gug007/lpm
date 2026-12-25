import type { KeyboardEvent } from "react";
import { CopyIcon } from "./icons";

// "Duplicates" is plural, so the floor is two; the dialog it opens can still
// push higher.
export const MIN_DUPES = 2;
export const MAX_DUPES = 10;

const STEP_BUTTON =
  "flex h-4 w-4 items-center justify-center text-[14px] leading-none transition-colors hover:text-[var(--text-primary)] disabled:opacity-30";

interface DuplicatesMenuItemProps {
  // Runs in all, the one in this project among them.
  count: number;
  onCount: (count: number) => void;
  onRun: () => void;
}

// The Send menu's Run in duplicates, with how many beside it: − and + there, or
// the left and right arrows while the row is picked.
export function DuplicatesMenuItem({ count, onCount, onRun }: DuplicatesMenuItemProps) {
  const step = (delta: number) => onCount(Math.min(MAX_DUPES, Math.max(MIN_DUPES, count + delta)));
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    step(e.key === "ArrowLeft" ? -1 : 1);
  };
  const copies = count - 1;

  return (
    <div className="flex w-full items-start gap-2 px-3 py-1.5 text-[11px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] has-focus-visible:bg-[var(--bg-hover)] has-focus-visible:text-[var(--text-primary)]">
      <button
        type="button"
        role="menuitem"
        onClick={onRun}
        onKeyDown={onKeyDown}
        className="flex min-w-0 flex-1 items-start gap-2 text-left outline-none"
      >
        <span className="flex shrink-0 items-center pt-0.5">
          <CopyIcon size={13} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate">Run in duplicates</span>
          <span aria-live="polite" className="text-[10px] leading-snug text-[var(--text-muted)]">
            Here plus {copies} new {copies === 1 ? "copy" : "copies"}, keep the best
          </span>
        </span>
      </button>
      <div className="flex shrink-0 items-center gap-1.5 pt-px text-[var(--text-muted)]">
        <button
          type="button"
          data-menu-aux
          tabIndex={-1}
          aria-label="Fewer duplicates"
          disabled={count <= MIN_DUPES}
          onClick={() => step(-1)}
          className={STEP_BUTTON}
        >
          −
        </button>
        <span className="min-w-[0.75rem] text-center text-[11px] tabular-nums text-[var(--text-secondary)]">{count}</span>
        <button
          type="button"
          data-menu-aux
          tabIndex={-1}
          aria-label="More duplicates"
          disabled={count >= MAX_DUPES}
          onClick={() => step(1)}
          className={STEP_BUTTON}
        >
          +
        </button>
      </div>
    </div>
  );
}
