import { CornerDownRightIcon } from "../icons";

// `mousedown` is let go so that the keyboard stays in the terminal or its input.
export function GoToProjectButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="flex h-5 min-w-0 max-w-[40%] shrink-0 items-center gap-1.5 rounded bg-[var(--bg-active)] px-2 text-[11px] font-medium hover:bg-[var(--bg-hover)]"
    >
      <span className="shrink-0 text-[var(--text-muted)] [&>svg]:h-3 [&>svg]:w-3">
        <CornerDownRightIcon />
      </span>
      <span className="truncate">Go to {label}</span>
    </button>
  );
}
