import { Bot, Ellipsis, FileText, Pencil, Search, SquareTerminal, type LucideIcon } from "lucide-react";
import type { WorkPart, WorkPartKind } from "../../conversation/workTally";
import { LineCounts } from "../LineCounts";

const ICONS: Record<WorkPartKind, LucideIcon> = {
  agents: Bot,
  read: FileText,
  searched: Search,
  edited: Pencil,
  ran: SquareTerminal,
  other: Ellipsis,
};

// One kind of step a turn's work line counts: "read 3", with its icon, or
// "edited 2 +39 −13" with the lines it came to.
export function ConversationWorkPart({
  part,
  lines,
}: {
  part: WorkPart;
  lines?: { added: number; removed: number };
}) {
  const Icon = ICONS[part.kind];
  return (
    <span className="flex shrink-0 items-center gap-1 whitespace-nowrap">
      <Icon size={12} aria-hidden="true" className="shrink-0" />
      {part.text}
      {lines && <LineCounts {...lines} className="ml-0.5 font-mono text-xs font-semibold" />}
    </span>
  );
}
