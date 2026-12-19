import type { MouseEvent } from "react";
import { ComposerRunningTag } from "./ComposerRunningTag";

// One model row of the composer's model menu. `cursor` is the model the level
// track below belongs to, moved by a click or the arrow keys; `running` marks
// what the terminal runs, so the two never share one mark.
export function ComposerModelMenuRow({
  id,
  label,
  cursor,
  running,
  badge,
  onMouseDown,
  onClick,
}: {
  id: string;
  label: string;
  cursor: boolean;
  running: boolean;
  // A word beside the name, such as the user's default.
  badge?: string;
  onMouseDown: (e: MouseEvent) => void;
  onClick: () => void;
}) {
  return (
    <button
      id={id}
      type="button"
      role="menuitemradio"
      aria-checked={cursor}
      onMouseDown={onMouseDown}
      onClick={onClick}
      className={`mx-1 flex w-[calc(100%-8px)] items-center gap-2 rounded-md px-2 py-[5px] text-left text-[12.5px] leading-4 transition-colors duration-75 ${
        cursor
          ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
          : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
      } ${running ? "font-medium" : ""}`}
    >
      <span
        aria-hidden
        className={`flex h-3 w-3 shrink-0 items-center justify-center rounded-full border-[1.5px] ${
          cursor ? "border-[var(--accent-cyan)]" : "border-[var(--text-muted)] opacity-60"
        }`}
      >
        {cursor && <span className="h-[5px] w-[5px] rounded-full bg-[var(--accent-cyan)]" />}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {badge && (
        <span className="shrink-0 rounded-full border border-[var(--border)] px-1.5 text-[10px] font-normal leading-[14px] text-[var(--text-secondary)]">
          {badge}
        </span>
      )}
      {running && <ComposerRunningTag />}
    </button>
  );
}
