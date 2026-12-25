import type { ReactNode } from "react";

interface HistoryEmptyProps {
  icon: ReactNode;
  title: string;
  hint: ReactNode;
  action?: { label: string; onClick: () => void };
}

export function HistoryEmpty({ icon, title, hint, action }: HistoryEmptyProps) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1 px-6 py-9 text-center">
      <span className="mb-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--bg-secondary)] text-[var(--text-muted)] [&>svg]:h-4 [&>svg]:w-4">
        {icon}
      </span>
      <span className="text-xs font-medium text-[var(--text-secondary)]">{title}</span>
      <span className="max-w-[300px] break-words text-[11px] leading-relaxed text-[var(--text-muted)]">{hint}</span>
      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-2.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)]"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
