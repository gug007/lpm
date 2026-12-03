import { memo } from "react";
import { lookupsLabel } from "../../conversation/rows";
import type { ToolItem } from "../../conversation/types";
import { ConversationMark, type MarkTone } from "./ConversationMark";
import { ConversationFoldRow } from "./ConversationFoldRow";
import { ConversationStep } from "./ConversationStep";
import { ConversationThought } from "./ConversationThought";
import { useConversationState, useFold } from "./conversationScope";

// A run of reads and searches as one line: "Read 3 files, searched twice".
export const ConversationLookups = memo(function ConversationLookups({ id, calls }: { id: string; calls: ToolItem[] }) {
  const live = useConversationState((state) => state.live);
  const [open, toggle] = useFold(id);
  const last = calls.findLast((call) => call.what !== "think") ?? calls[0];
  const tone: MarkTone = calls.some((call) => call.state === "failed")
    ? "failed"
    : last.state === "running"
      ? live
        ? "running"
        : "stopped"
      : "done";
  return (
    <div>
      <ConversationFoldRow open={open} onToggle={toggle}>
        <ConversationMark tone={tone} />
        <span className="text-[var(--text-secondary)]">{lookupsLabel(calls, live)}</span>
      </ConversationFoldRow>
      {open && (
        <div className="pb-1 pl-3">
          {calls.map((call) =>
            call.what === "think" ? (
              <ConversationThought key={call.id} item={call} />
            ) : (
              <ConversationStep key={call.id} item={call} />
            ),
          )}
        </div>
      )}
    </div>
  );
}, (a, b) => a.calls.length === b.calls.length && a.calls.every((call, i) => call === b.calls[i]));
