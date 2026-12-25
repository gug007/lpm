import { Maximize2, Minimize2 } from "lucide-react";
import { COMPOSER_TOOLTIP_DELAY_MS } from "../composerText";
import { Tooltip } from "./ui/Tooltip";

// In the corner of an input whose prompt is longer than it shows: opens it to
// about half the window, and makes it small again.
export function ComposerExpandButton({ expanded, onToggle, lower }: { expanded: boolean; onToggle: () => void; lower: boolean }) {
  const label = expanded ? "Make the input smaller" : "Make the input taller";
  const Icon = expanded ? Minimize2 : Maximize2;
  return (
    <div className={`absolute right-2 ${lower ? "top-9" : "top-1.5"}`}>
      <Tooltip content={label} delay={COMPOSER_TOOLTIP_DELAY_MS}>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onToggle}
          aria-label={label}
          aria-expanded={expanded}
          className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--composer-surface)] text-[var(--composer-fg-muted)] transition-colors hover:bg-[var(--composer-active-bg)] hover:text-[var(--composer-fg)]"
        >
          <Icon size={13} strokeWidth={1.75} />
        </button>
      </Tooltip>
    </div>
  );
}
