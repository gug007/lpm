import { GitMergeConflict } from "lucide-react";
import { useFooterCompact } from "../hooks/useFooterCompact";
import { isMergeOpen, type OpenMerge } from "../mergeOpen";
import { plural } from "../projectArchive";

interface MergeOpenButtonProps {
  status: OpenMerge;
  onClick: () => void;
}

/** In the footer while a merge or a rebase is half done: the conflicts left in
 *  it, then the way to finish it. */
export function MergeOpenButton({ status, onClick }: MergeOpenButtonProps) {
  const compact = useFooterCompact();
  if (!isMergeOpen(status)) return null;
  const left = status.conflicts ?? 0;
  const verb = status.halfway === "rebase" ? "rebase" : "merge";
  const label = left > 0 ? plural(left, "conflict") : `Finish ${verb}`;
  const title = left > 0 ? `${label} left to resolve` : `Every conflict is resolved. Finish the ${verb}`;
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={compact ? title : undefined}
      className="flex items-center gap-1 whitespace-nowrap rounded-md border border-[color-mix(in_srgb,var(--accent-red)_45%,var(--composer-border))] bg-[var(--composer-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-red-text)] transition-all duration-100 hover:bg-[var(--composer-hover-bg)] active:scale-[0.97]"
    >
      <GitMergeConflict size={12} />
      <span className="tabular-nums">{compact && left > 0 ? left : label}</span>
    </button>
  );
}
