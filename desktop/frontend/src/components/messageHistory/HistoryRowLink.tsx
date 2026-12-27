import type { ReactNode } from "react";

interface HistoryRowLinkProps {
  title?: string;
  onClick: () => void;
  children: ReactNode;
}

// A link among a row's small print. The rest of the row still picks its prompt.
export function HistoryRowLink({ title, onClick, children }: HistoryRowLinkProps) {
  return (
    <button
      type="button"
      title={title}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="flex min-w-0 items-center gap-0.5 rounded-sm text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)]"
    >
      {children}
    </button>
  );
}
