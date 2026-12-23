import { CheckIcon } from "../icons";

interface ViewedToggleProps {
  path: string;
  viewed: boolean;
  // It was ticked, then changed.
  changedSince: boolean;
  // Ticking leaves the file where it is, open on its own.
  alone?: boolean;
  onToggle: () => void;
}

function titleOf(viewed: boolean, alone: boolean) {
  if (alone) return viewed ? "Take the tick away" : "Tick this file off";
  return viewed ? "Show this file again" : "Tick this file off and fold it away";
}

/** Ticks a file off: in a stack of diffs, that folds it away. */
export function ViewedToggle({ path, viewed, changedSince, alone = false, onToggle }: ViewedToggleProps) {
  return (
    <>
      {changedSince && (
        <span className="shrink-0 text-[11px] text-[var(--accent-amber-text)]">Changed since you viewed it</span>
      )}
      <button
        type="button"
        role="checkbox"
        aria-checked={viewed}
        aria-label={`Viewed ${path}`}
        title={titleOf(viewed, alone)}
        onClick={onToggle}
        className={`-my-0.5 flex h-6 shrink-0 items-center gap-1.5 rounded-md px-1.5 text-[11px] font-medium transition-colors hover:bg-[var(--bg-hover)] ${
          viewed ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        }`}
      >
        <span
          className={`flex h-3.5 w-3.5 items-center justify-center rounded-[4px] border [&_svg]:h-2.5 [&_svg]:w-2.5 ${
            viewed
              ? "border-transparent bg-[var(--text-primary)] text-[var(--bg-primary)]"
              : "border-[var(--text-muted)]"
          }`}
        >
          {viewed && <CheckIcon />}
        </span>
        Viewed
      </button>
    </>
  );
}
