import type { ToolItem } from "../../conversation/types";
import type { MarkTone } from "./ConversationMark";
import { useAgentTime } from "./useAgentTime";

// An agent's time on a line of its own, so the clock redraws this alone.
export function ConversationAgentTime({ item, tone, className = "" }: { item: ToolItem; tone: MarkTone; className?: string }) {
  const time = useAgentTime(item, tone);
  return time ? <span className={`${className} shrink-0 tabular-nums text-[var(--text-muted)]`}>{time}</span> : null;
}
