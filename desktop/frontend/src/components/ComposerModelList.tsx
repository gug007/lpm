import type { MouseEvent, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import type { AIModelOption } from "../types";

// Codex's longer model list scrolls past this rather than pushing the panel over
// the terminal output behind it.
const LIST_MAX_HEIGHT = 236;

// The models of a composer's model menu: the ones it leads with, and the rest
// folded under "More models".
export function ComposerModelList({
  top,
  rest,
  showMore,
  renderRow,
  onMouseDown,
  onShowMore,
}: {
  top: AIModelOption[];
  rest: AIModelOption[];
  showMore: boolean;
  renderRow: (model: AIModelOption) => ReactNode;
  onMouseDown: (e: MouseEvent) => void;
  onShowMore: () => void;
}) {
  return (
    <div style={{ maxHeight: LIST_MAX_HEIGHT }} className="shrink-0 overflow-y-auto pb-1.5">
      {top.map(renderRow)}
      {rest.length > 0 &&
        (showMore ? (
          rest.map(renderRow)
        ) : (
          <button
            type="button"
            onMouseDown={onMouseDown}
            onClick={onShowMore}
            className="mx-1 flex w-[calc(100%-8px)] items-center gap-2 rounded-md px-2 py-[5px] text-left text-[12px] leading-4 text-[var(--text-muted)] transition-colors duration-75 hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]"
          >
            <ChevronRight size={11} strokeWidth={2} className="-mx-0.5 shrink-0" />
            <span className="flex-1">More models</span>
            <span className="tabular-nums">{rest.length}</span>
          </button>
        ))}
    </div>
  );
}
