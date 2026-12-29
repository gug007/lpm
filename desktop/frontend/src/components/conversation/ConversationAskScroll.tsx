import { useRef, type ReactNode } from "react";
import { ArrowDown } from "lucide-react";
import { count } from "../../count";
import { prefersReducedMotion } from "../../hooks/usePrefersReducedMotion";
import { askRoom, SCROLLS, SCROLLS_COMPACT } from "./askScroll";
import { HAIRLINE } from "./conversationScope";
import { LINES_BAR_PX, useLinesLeft } from "./useLinesLeft";

// What a question is about, `text`, in a box that scrolls on its own so the
// answers under it stay in view. While lines are left below, a bar over its foot
// says how many, so nobody takes the start of a command for all of it.
export function ConversationAskScroll({
  text,
  compact = false,
  children,
}: {
  text: string;
  compact?: boolean;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const left = useLinesLeft(box, content);
  const toEnd = () =>
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: prefersReducedMotion() ? "auto" : "smooth" });
  return (
    <div className={`relative flex flex-col overflow-hidden rounded-md ${askRoom(text)}`}>
      <div ref={box} className={compact ? SCROLLS_COMPACT : SCROLLS}>
        <div ref={content} className="flex flex-col gap-2">
          {children}
        </div>
      </div>
      {left && (
        <button
          type="button"
          // The card keeps the keyboard, so its keys go on answering.
          onMouseDown={(e) => e.preventDefault()}
          onClick={toEnd}
          title="Go to the end"
          style={{ height: LINES_BAR_PX }}
          className={`absolute inset-x-0 bottom-0 flex items-center gap-1.5 border-t bg-[color-mix(in_srgb,var(--text-primary)_12%,var(--terminal-bg))] text-[var(--text-secondary)] hover:text-[var(--text-primary)] ${compact ? "px-2 text-[10.5px]" : "px-2.5 text-[11px]"} ${HAIRLINE}`}
        >
          <ArrowDown size={11} aria-hidden="true" className="shrink-0" />
          <span className="font-medium tabular-nums text-[var(--text-primary)]">
            {count(left.below, "more line", "more lines")} below
          </span>
          <span className="ml-auto tabular-nums">{left.total} in all</span>
        </button>
      )}
    </div>
  );
}
