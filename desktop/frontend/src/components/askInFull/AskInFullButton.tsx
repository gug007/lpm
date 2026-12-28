import { Maximize2 } from "lucide-react";

interface AskInFullButtonProps {
  open: boolean;
  onToggle: () => void;
  /** The pointer or the keyboard came to it, or left. */
  onNear: (near: boolean) => void;
}

/** In the corner of a sidebar question: opens it in full beside its card, and
 *  closes it again. */
export function AskInFullButton({ open, onToggle, onNear }: AskInFullButtonProps) {
  return (
    <button
      type="button"
      aria-label="Open the question in full"
      aria-expanded={open}
      title={open ? "Close" : "Open in full"}
      onPointerEnter={() => onNear(true)}
      onPointerLeave={() => onNear(false)}
      onFocus={() => onNear(true)}
      onBlur={() => onNear(false)}
      // What had the keyboard gets it back once the question closes.
      onMouseDown={(e) => e.preventDefault()}
      // A double click's second one would close it again.
      onClick={(e) => e.detail < 2 && onToggle()}
      className={`-mr-[5px] -mt-[3px] ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-md outline-none transition-colors focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]/60 ${
        open
          ? "bg-[var(--accent-amber)]/[0.18] text-[var(--accent-amber-text)]"
          : "text-[var(--text-secondary)] hover:bg-[var(--bg-active)] hover:text-[var(--text-primary)]"
      }`}
    >
      <Maximize2 size={12} aria-hidden="true" />
    </button>
  );
}
