import type { ReactNode } from "react";

export function FeedbackBotMessage({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="flex items-start gap-2.5">
      <span
        aria-hidden="true"
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] bg-[var(--text-primary)] text-[8.5px] font-bold tracking-tight text-[var(--bg-primary)]"
      >
        lpm
      </span>
      <div
        className={`${wide ? "max-w-[640px]" : "max-w-[500px]"} min-w-0 rounded-[4px_14px_14px_14px] bg-[var(--bg-secondary)] px-3.5 py-2.5 text-[13px] leading-[1.55] text-[var(--text-primary)]`}
      >
        {children}
      </div>
    </div>
  );
}
