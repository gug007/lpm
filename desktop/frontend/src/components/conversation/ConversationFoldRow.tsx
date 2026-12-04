import type { MouseEvent, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { ROW_HOVER } from "./conversationScope";
import { useStepLine } from "./stepLine";

const ROW = `flex min-w-0 items-center text-left ${ROW_HOVER}`;
const CARD_ROW = `${ROW} h-8 gap-2 px-3 text-[13px]`;
// A plain line, its chevron showing only under the pointer or once it's open.
const LINE = `${ROW} group/fold h-[22px] gap-1.5 rounded-[5px] px-1.5 text-[12.5px]`;

// A one-line row that opens what's under it, its chevron turning as it does.
// `aside` sits after it on the same line, a control of its own.
export function ConversationFoldRow({
  open,
  onToggle,
  onContextMenu,
  aside,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  onContextMenu?: (e: MouseEvent) => void;
  aside?: ReactNode;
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
      className={`${line ? LINE : CARD_ROW} ${aside ? "flex-1" : "w-full"}`}
    >
      {children}
      <ChevronRight
        size={12}
        aria-hidden="true"
        className={`ml-auto shrink-0 text-[var(--text-muted)] transition-[transform,opacity] ${open ? "rotate-90" : ""} ${chevron}`}
      />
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
