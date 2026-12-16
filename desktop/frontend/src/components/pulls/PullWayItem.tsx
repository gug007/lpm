import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

interface PullWayItemProps {
  Icon: LucideIcon;
  label: string;
  detail: ReactNode;
  /** For the ways that make or open a copy. */
  accent?: boolean;
  onClick: () => void;
}

export function PullWayItem({ Icon, label, detail, accent, onClick }: PullWayItemProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-[11px] rounded-md px-2.5 py-[7px] text-left text-[var(--text-primary)] outline-none transition-colors hover:bg-[var(--bg-hover)] focus-visible:bg-[var(--bg-hover)]"
    >
      <Icon
        size={15}
        strokeWidth={1.8}
        className={`shrink-0 ${accent ? "text-[var(--accent-blue)]" : "text-[var(--text-secondary)]"}`}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px]">{label}</span>
        <span className="block truncate text-[11px] text-[var(--text-muted)]">{detail}</span>
      </span>
    </button>
  );
}
