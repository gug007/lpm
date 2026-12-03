import { useNow } from "../../hooks/useNow";
import { formatDuration } from "../../jobsFormat";
import type { ToolItem } from "../../conversation/types";
import type { MarkTone } from "./ConversationMark";

// How long a subagent took, or while it works, how long it has been at it.
export function useAgentTime(item: ToolItem, tone: MarkTone): string | undefined {
  const running = tone === "running";
  const now = useNow(running && item.at !== undefined, 1000);
  if (running) return item.at !== undefined ? formatDuration(Math.max(0, Math.floor((now - item.at) / 1000))) : "Running";
  if (tone === "stopped") return "Stopped";
  return item.agent?.took !== undefined ? formatDuration(item.agent.took) : undefined;
}
