import { StopIcon } from "../../icons";

interface JobStopButtonProps {
  // Which runs it ends, when there's more than one.
  label?: string;
  // It was pressed and the run hasn't ended yet.
  disabled?: boolean;
  onStop: () => void;
}

export function JobStopButton({ label = "Stop", disabled, onStop }: JobStopButtonProps) {
  return (
    <button
      type="button"
      onClick={onStop}
      disabled={disabled}
      className="flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium text-[var(--text-secondary)] transition-colors enabled:hover:bg-[var(--bg-hover)] enabled:hover:text-[var(--accent-red)] disabled:opacity-40"
    >
      <StopIcon />
      {label}
    </button>
  );
}
