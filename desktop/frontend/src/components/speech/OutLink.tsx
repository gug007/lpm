import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { BrowserOpenURL } from "../../../bridge/runtime";

export function OutLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => BrowserOpenURL(href)}
      className="inline-flex items-center gap-0.5 text-[11px] text-[var(--text-secondary)] underline decoration-[var(--border)] underline-offset-2 transition-colors hover:text-[var(--text-primary)] hover:decoration-current"
    >
      {children}
      <ArrowUpRight aria-hidden size={11} />
    </button>
  );
}
