import type { ReactNode } from "react";
import { FLOATING_CARD_TILE } from "./ui/floatingCard";

export function GenerateCardHeader({ icon, title, line }: { icon: ReactNode; title: string; line: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className={FLOATING_CARD_TILE}>{icon}</span>
      <div className="min-w-0 flex-1">
        <h2 id="generate-request-title" className="text-sm font-semibold text-[var(--text-primary)]">
          {title}
        </h2>
        <p className="truncate text-[11px] text-[var(--text-muted)]">{line}</p>
      </div>
    </div>
  );
}
