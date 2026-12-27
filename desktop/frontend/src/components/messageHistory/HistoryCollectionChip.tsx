import type { MouseEvent, ReactNode } from "react";

interface HistoryCollectionChipProps {
  active: boolean;
  onClick: () => void;
  onContextMenu?: (e: MouseEvent) => void;
  icon?: ReactNode;
  count?: number;
  children: ReactNode;
}

// A filter pill. A folder's and Scheduled's show how much they hold.
export function HistoryCollectionChip({
  active,
  onClick,
  onContextMenu,
  icon,
  count,
  children,
}: HistoryCollectionChipProps) {
  const tone = active
    ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
    : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]";
  return (
    <button
      type="button"
      onClick={onClick}
      onContextMenu={onContextMenu}
      aria-pressed={active}
      aria-haspopup={onContextMenu && "menu"}
      className={`flex h-[26px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-medium transition-colors [&>svg]:h-3 [&>svg]:w-3 ${tone}`}
    >
      {icon}
      <span className="max-w-[140px] truncate">{children}</span>
      {count !== undefined && count > 0 && <span className="text-[10px] tabular-nums">{count}</span>}
    </button>
  );
}
