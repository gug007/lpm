import type { ReactNode } from "react";

/** Under a field whose text isn't in the file yet. */
export function ConfigNote({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <span role="status" className="text-[11px] text-[var(--accent-amber-text)]">
      {children}
    </span>
  );
}
