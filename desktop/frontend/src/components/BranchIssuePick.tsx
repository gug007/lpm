import { CircleDot, X } from "lucide-react";
import type { OpenIssue } from "../issues";

interface BranchIssuePickProps {
  issue: OpenIssue | null;
  listing: boolean;
  disabled: boolean;
  onList: () => void;
  onClear: () => void;
}

/** Beside a new branch's name: the issue the branch is for, or the way to pick one. */
export function BranchIssuePick({ issue, listing, disabled, onList, onClear }: BranchIssuePickProps) {
  if (!issue) {
    return (
      <button
        type="button"
        onClick={onList}
        disabled={disabled}
        aria-expanded={listing}
        className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] px-2 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
      >
        <CircleDot size={12} className="text-[var(--text-muted)]" />
        From issue…
      </button>
    );
  }
  return (
    <span className="flex h-7 min-w-0 items-center gap-1.5 text-[12px]">
      <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-[var(--accent-violet-text)]">#{issue.number}</span>
      <span className="min-w-0 truncate text-[var(--text-primary)]" title={issue.title}>
        {issue.title}
      </span>
      <button
        type="button"
        onClick={onClear}
        disabled={disabled}
        aria-label="Don't start from this issue"
        className="shrink-0 rounded-md p-0.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
      >
        <X size={13} />
      </button>
    </span>
  );
}
