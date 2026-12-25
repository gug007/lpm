interface HistoryScopeTabProps {
  active: boolean;
  onClick: () => void;
  children: string;
}

// A two-state scope switch — the "where" axis, visually distinct from the
// collection chips (the "what" axis) so the two never read as one filter set.
export function HistoryScopeTab({ active, onClick, children }: HistoryScopeTabProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex h-5 items-center rounded-md px-2.5 text-[11px] font-medium transition-colors ${
        active
          ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
          : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
      }`}
    >
      {children}
    </button>
  );
}
