import type { ReactNode } from "react";
import { Tooltip } from "../ui/Tooltip";

interface ToolbarToggleProps {
  label: string;
  hint: string;
  icon: ReactNode;
  on: boolean;
  onChange: (on: boolean) => void;
}

// A way of showing the diffs that is on or off, in the row above them.
export function ToolbarToggle({ label, hint, icon, on, onChange }: ToolbarToggleProps) {
  return (
    <Tooltip content={hint} side="bottom">
      <button
        type="button"
        onClick={() => onChange(!on)}
        aria-pressed={on}
        className={`flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 text-[11px] font-medium transition-colors hover:text-[var(--text-primary)] ${
          on
            ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
            : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
        }`}
      >
        {icon}
        {label}
      </button>
    </Tooltip>
  );
}
