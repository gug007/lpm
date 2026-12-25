import { WrapText } from "lucide-react";
import { Tooltip } from "../ui/Tooltip";

interface WrapToggleProps {
  on: boolean;
  onChange: (on: boolean) => void;
}

export function WrapToggle({ on, onChange }: WrapToggleProps) {
  return (
    <Tooltip content="Wrap long lines" side="bottom">
      <button
        type="button"
        onClick={() => onChange(!on)}
        aria-pressed={on}
        className={`flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-[11px] font-medium transition-colors hover:text-[var(--text-primary)] ${
          on
            ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
            : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)]"
        }`}
      >
        <WrapText size={13} strokeWidth={1.9} />
        Wrap
      </button>
    </Tooltip>
  );
}
