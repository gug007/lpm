import type { ReactNode } from "react";

// A missing key's description, led by an amber "Needed".
export function NeededNote({ children }: { children: ReactNode }) {
  return (
    <span className="flex flex-wrap items-center gap-x-1.5">
      <span className="rounded-full bg-[color-mix(in_srgb,var(--accent-amber)_14%,transparent)] px-2 py-px text-[10.5px] font-semibold text-[var(--accent-amber-text)]">
        Needed
      </span>
      {children}
    </span>
  );
}
