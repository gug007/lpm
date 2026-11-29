import type { ReactNode } from "react";

// A plan row's value once the plan runs and can't be changed.
export function TalkShown({ children }: { children: ReactNode }) {
  return <span className="min-w-0 truncate text-[13px] font-medium text-[var(--text-primary)]">{children}</span>;
}
