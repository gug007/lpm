import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";

// What saving a login would lose, under the choice or the fields that lose it.
export function LoginWarning({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="flex gap-1.5 text-[11.5px] leading-snug text-[var(--accent-amber)]"
    >
      <TriangleAlert size={13} className="mt-px shrink-0" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
