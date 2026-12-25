import type { ReactNode } from "react";

// One numbered thing to do, with the buttons that help do it.
export function SetupStep({
  number,
  actions,
  children,
}: {
  number: number;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[var(--border)] px-3 py-2 text-[12.5px] text-[var(--text-primary)] first:border-t-0">
      <span
        aria-hidden
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--bg-active)] text-[11px] font-semibold text-[var(--text-secondary)]"
      >
        {number}
      </span>
      <span className="flex min-h-7 min-w-0 flex-[1_1_16rem] items-center">
        <span className="min-w-0">{children}</span>
      </span>
      {actions && <span className="flex shrink-0 gap-2">{actions}</span>}
    </li>
  );
}
