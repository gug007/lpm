import type { MouseEvent } from "react";

// A session mode under the level track, Claude's Ultracode: a switch rather than
// a step, because it rides on top of a level instead of sitting past Max. A model
// that can't take it keeps the row, disabled, with the reason in place of the
// description.
export function ComposerLevelModeRow({
  id,
  label,
  description,
  on,
  offered,
  onMouseDown,
  onToggle,
}: {
  id: string;
  label: string;
  description: string;
  on: boolean;
  offered: boolean;
  onMouseDown: (e: MouseEvent) => void;
  onToggle: () => void;
}) {
  return (
    <button
      id={id}
      type="button"
      role="menuitemcheckbox"
      aria-checked={on}
      disabled={!offered}
      onMouseDown={onMouseDown}
      onClick={onToggle}
      className="mx-1 flex w-[calc(100%-8px)] items-center gap-3 rounded-md px-2 py-1.5 text-left transition-colors duration-75 enabled:hover:bg-[var(--bg-hover)] disabled:cursor-default"
    >
      <span className={`min-w-0 flex-1 ${offered ? "" : "opacity-50"}`}>
        <span className="block text-[12.5px] leading-4 text-[var(--text-primary)]">{label}</span>
        <span className="mt-0.5 line-clamp-2 text-[11px] leading-[15px] text-[var(--text-muted)]">
          {description}
        </span>
      </span>
      <span
        aria-hidden
        className={`relative h-[18px] w-[30px] shrink-0 rounded-full transition-colors duration-100 ${
          on ? "bg-[var(--accent-cyan)]" : "bg-[var(--bg-active)]"
        } ${offered ? "" : "opacity-40"}`}
      >
        <span
          className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow-sm transition-[left] duration-100 ${
            on ? "left-[14px]" : "left-[2px]"
          }`}
        />
      </span>
    </button>
  );
}
