import { Bot, Ellipsis, FileText, Pencil, Search, SquareTerminal, type LucideIcon } from "lucide-react";
import type { WorkPart, WorkPartKind } from "../../conversation/workTally";

const ICONS: Record<WorkPartKind, LucideIcon> = {
  agents: Bot,
  read: FileText,
  searched: Search,
  edited: Pencil,
  ran: SquareTerminal,
  other: Ellipsis,
};

// One kind of step a turn's work line counts: "read 3", with its icon.
export function ConversationWorkPart({ part }: { part: WorkPart }) {
  const Icon = ICONS[part.kind];
  return (
    <span className="flex shrink-0 items-center gap-1 whitespace-nowrap">
      <Icon size={12} aria-hidden="true" className="shrink-0" />
      {part.text}
    </span>
  );
}
