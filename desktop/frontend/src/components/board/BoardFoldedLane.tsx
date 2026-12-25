import type { MouseEvent, Ref } from "react";

interface BoardFoldedLaneProps {
  label: string;
  tone: string;
  count: number;
  onOpen: (e: MouseEvent) => void;
  ref?: Ref<HTMLButtonElement>;
}

/** A lane folded to a strip: its colour, how many cards it holds and its name.
 *  A click anywhere on it opens it again. */
export function BoardFoldedLane({ label, tone, count, onOpen, ref }: BoardFoldedLaneProps) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={onOpen}
      aria-label={`Open ${label}, ${count} ${count === 1 ? "card" : "cards"}`}
      title={`Open ${label}`}
      className="flex h-full min-h-[132px] w-full flex-col items-center rounded-xl bg-[var(--bg-sidebar)] text-[12px] font-medium text-[var(--text-secondary)] outline-none transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[var(--text-muted)]"
    >
      <span className="sticky top-0 flex flex-col items-center gap-2 overflow-hidden rounded-xl pb-3 pt-3.5">
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: tone }} aria-hidden="true" />
        <span className={`tabular-nums ${count > 0 ? "text-[var(--text-primary)]" : "text-[var(--text-muted)]"}`}>{count}</span>
        <span className="whitespace-nowrap [writing-mode:vertical-rl]">{label}</span>
      </span>
    </button>
  );
}
