import type { ReactNode } from "react";

/** Under an agent's accounts when the shell profile sets its folder itself,
 *  which wins over the account a project is set to. */
export function ShellProfileNote({ children }: { children: ReactNode }) {
  return (
    <div className="mt-3 flex items-start gap-2 px-1 text-[10px] leading-relaxed text-[var(--text-muted)]">
      <span className="mt-px shrink-0 rounded border border-[var(--border)] px-1.5 py-px font-medium uppercase tracking-wide">
        Note
      </span>
      <p>{children}</p>
    </div>
  );
}
