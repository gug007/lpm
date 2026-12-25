import type { ReactNode } from "react";
import { XIcon } from "../icons";

interface HistoryCollectionChipProps {
  active: boolean;
  onClick: () => void;
  icon?: ReactNode;
  count?: number;
  onDelete?: () => void;
  children: ReactNode;
}

// A filter pill. Folders (onDelete) show a count and swap their leading icon
// to a delete button on hover; the rest are plain pills (All / Favorites).
export function HistoryCollectionChip({ active, onClick, icon, count, onDelete, children }: HistoryCollectionChipProps) {
  const tone = active
    ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
    : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]";
  const text = (
    <>
      <span className="max-w-[140px] truncate">{children}</span>
      {count !== undefined && count > 0 && (
        <span className="text-[10px] tabular-nums">{count}</span>
      )}
    </>
  );
  if (!onDelete) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={`flex h-[26px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-medium transition-colors [&>svg]:h-3 [&>svg]:w-3 ${tone}`}
      >
        {icon}
        {text}
      </button>
    );
  }
  return (
    <div
      className={`group flex h-[26px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-medium transition-colors ${tone}`}
    >
      <span className="relative flex h-3 w-3 shrink-0 items-center justify-center">
        <span className="flex transition-opacity group-hover:opacity-0 [&>svg]:h-3 [&>svg]:w-3">{icon}</span>
        <button
          type="button"
          onClick={onDelete}
          title="Delete folder"
          className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity hover:text-[var(--accent-red)] group-hover:pointer-events-auto group-hover:opacity-100 [&>svg]:h-3 [&>svg]:w-3"
        >
          <XIcon />
        </button>
      </span>
      <button type="button" onClick={onClick} aria-pressed={active} className="flex items-center gap-1.5">
        {text}
      </button>
    </div>
  );
}
