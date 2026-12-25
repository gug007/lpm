import { PencilIcon, PlayIcon, RefreshIcon, StopIcon } from "../icons";

interface StartMenuRowActionsProps {
  /** Absent for a choice that isn't a profile of the project's own. */
  onEdit?: () => void;
  onToggle: () => void;
  running?: boolean;
  restart?: boolean;
  alignTop?: boolean;
}

const BUTTON =
  "rounded p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)] group-hover:opacity-100 group-has-focus-visible:opacity-100";

// A row's buttons, shown while the pointer or the keyboard is on the row.
export function StartMenuRowActions({
  onEdit,
  onToggle,
  running,
  restart = false,
  alignTop = false,
}: StartMenuRowActionsProps) {
  return (
    <span className={`flex shrink-0 items-center gap-1 ${alignTop ? "mt-[6px]" : ""}`}>
      {onEdit && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          aria-label="Edit"
          className={BUTTON}
        >
          <PencilIcon size={12} />
        </button>
      )}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        aria-label={restart ? "Restart" : running ? "Stop" : "Start"}
        className={BUTTON}
      >
        {restart ? <RefreshIcon /> : running ? <StopIcon /> : <PlayIcon />}
      </button>
    </span>
  );
}
