import { ArrowDown, ArrowUp, LoaderCircle, RefreshCw } from "lucide-react";
import { useFooterCompact } from "../hooks/useFooterCompact";
import type { SyncAction } from "../syncAction";

const ICONS = { push: ArrowUp, pull: ArrowDown, sync: RefreshCw };

interface SyncButtonProps {
  action: SyncAction;
  busy: boolean;
  onClick: () => void;
}

export function SyncButton({ action, busy, onClick }: SyncButtonProps) {
  const compact = useFooterCompact();
  const label = compact ? action.short : action.label;
  const Icon = busy ? LoaderCircle : ICONS[action.kind];
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      title={busy ? "Syncing…" : action.title}
      aria-label={compact ? action.title : undefined}
      className="flex items-center gap-1 whitespace-nowrap rounded-md border border-[var(--composer-border)] bg-[var(--composer-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--composer-fg-secondary)] transition-all duration-100 hover:bg-[var(--composer-hover-bg)] hover:text-[var(--composer-fg)] active:scale-[0.97] disabled:opacity-40"
    >
      <Icon size={12} className={busy ? "animate-spin" : undefined} />
      {label && <span className="tabular-nums">{label}</span>}
    </button>
  );
}
