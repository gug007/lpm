import type { LucideIcon } from "lucide-react";
import type { RefObject } from "react";
import type { HoverPopup } from "../hooks/useHoverPopup";

interface SidebarRowCountButtonProps {
  ref: RefObject<HTMLButtonElement | null>;
  popup: HoverPopup;
  Icon: LucideIcon;
  iconSize: number;
  count: number;
  ariaLabel: string;
  onClick: () => void;
}

// A count on a project's sidebar row that opens a card on hover. Pressing it
// neither selects nor drags the row.
export function SidebarRowCountButton({ ref, popup, Icon, iconSize, count, ariaLabel, onClick }: SidebarRowCountButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      {...popup.trigger}
      aria-label={ariaLabel}
      aria-haspopup="dialog"
      aria-expanded={popup.open}
      className="inline-flex shrink-0 items-center gap-0.5 rounded px-0.5 tabular-nums text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
    >
      <Icon size={iconSize} aria-hidden />
      {count}
    </button>
  );
}
