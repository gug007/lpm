import type { MouseEvent, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { ROW_HOVER } from "./conversationScope";
import { useStepLine } from "./stepLine";

const ROW = `flex min-w-0 text-left ${ROW_HOVER}`;
const CARD_ROW = `${ROW} gap-2 px-3 text-[13px]`;
// A plain line, its chevron showing only under the pointer or once it's open.
const LINE = `${ROW} group/fold gap-1.5 rounded-[5px] px-1.5 text-[12.5px]`;
// One line high; or, when what it says may wrap, a line high at least, with
// what it holds kept to the first line by sitting in a box one line tall.
const ONE_LINE = { card: "h-8 items-center", line: "h-[22px] items-center" };
const WRAPPING = { card: "min-h-8 items-start py-2 leading-4", line: "min-h-[22px] items-start py-[3px] leading-4" };
export const FIRST_LINE = "flex h-4 shrink-0 items-center";

// A row that opens what's under it, its chevron turning as it does: one line,
// unless it `wraps`. `aside` sits after it on the same line, a control of its own.
export function ConversationFoldRow({
  open,
  onToggle,
  onContextMenu,
  aside,
  wraps = false,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  onContextMenu?: (e: MouseEvent) => void;
  aside?: ReactNode;
  wraps?: boolean;
  children: ReactNode;
}) {
  const line = useStepLine();
  const chevron = line && !open ? "opacity-0 group-hover/fold:opacity-100 group-focus-visible/fold:opacity-100" : "";
  const button = (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      onContextMenu={onContextMenu}
      className={`${line ? LINE : CARD_ROW} ${(wraps ? WRAPPING : ONE_LINE)[line ? "line" : "card"]} ${aside ? "flex-1" : "w-full"}`}
    >
      {children}
      <span className={`ml-auto ${FIRST_LINE}`}>
        <ChevronRight
          size={12}
          aria-hidden="true"
          className={`text-[var(--text-muted)] transition-[transform,opacity] ${open ? "rotate-90" : ""} ${chevron}`}
        />
      </span>
    </button>
  );
  if (!aside) return button;
  return (
    <div className="flex w-full min-w-0 items-center">
      {button}
      {aside}
    </div>
  );
}
