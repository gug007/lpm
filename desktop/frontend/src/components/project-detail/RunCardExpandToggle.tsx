import { ChevronDown } from "lucide-react";

export function RunCardExpandToggle({ expanded, onToggle }: { expanded: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      className="ml-auto inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-1 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
    >
      {expanded ? "Show less" : "Show more"}
      <ChevronDown size={12} className={`transition-transform ${expanded ? "rotate-180" : ""}`} />
    </button>
  );
}
