import type { ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { ListEnd } from "../sidebarAskDock";

interface SidebarEdgeStripProps {
  end: ListEnd;
  /** The arrow's color class. */
  tone: string;
  title?: string;
  onClick: () => void;
  children: ReactNode;
}

/** A line at an end of the project list for an agent past it, its arrow
 *  pointing the way. */
export function SidebarEdgeStrip({ end, tone, title, onClick, children }: SidebarEdgeStripProps) {
  const Arrow = end === "above" ? ArrowUp : ArrowDown;
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="my-1 flex w-full shrink-0 items-center gap-[9px] rounded-md py-1 pl-[9px] pr-3 text-left text-[12px] leading-[17px] text-[var(--text-muted)] outline-none transition-colors hover:bg-[var(--bg-hover)] focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]/60"
    >
      <Arrow size={14} aria-hidden="true" className={`shrink-0 ${tone}`} />
      {children}
    </button>
  );
}
