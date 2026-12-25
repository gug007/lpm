import type { ReactNode } from "react";

// Words a search found.
export function MatchMark({ children }: { children: ReactNode }) {
  return (
    <mark className="rounded-[3px] bg-[color-mix(in_srgb,var(--accent-amber)_30%,transparent)] px-px text-inherit">
      {children}
    </mark>
  );
}
