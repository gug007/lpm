import type { MouseEvent, ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { ROW_HOVER } from "./conversationScope";

// A one-line row that opens what's under it, its chevron turning as it does.
export function ConversationFoldRow({
  open,
  onToggle,
  onContextMenu,
  children,
}: {
  open: boolean;
  onToggle: () => void;
  onContextMenu?: (e: MouseEvent) => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      onContextMenu={onContextMenu}
      className={`flex h-8 w-full min-w-0 items-center gap-2 rounded-lg px-3 text-left text-[13px] ${ROW_HOVER}`}
    >
      {children}
      <ChevronRight
        size={12}
        aria-hidden="true"
        className={`ml-auto shrink-0 text-[var(--text-muted)] transition-transform ${open ? "rotate-90" : ""}`}
      />
    </button>
  );
}
