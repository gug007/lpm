import { useState } from "react";
import { lookupsLabel } from "../../conversation/rows";
import type { ToolItem } from "../../conversation/types";
import { ConversationDot, type DotTone } from "./ConversationDot";
import { ConversationFoldRow } from "./ConversationFoldRow";
import { ConversationStep } from "./ConversationStep";
import { SURFACE, useConversationScope } from "./conversationScope";

// A run of reads and searches as one line: "Read 3 files, searched twice".
export function ConversationLookups({ calls }: { calls: ToolItem[] }) {
  const { live } = useConversationScope();
  const [open, setOpen] = useState(false);
  const last = calls[calls.length - 1];
  const tone: DotTone = calls.some((call) => call.state === "failed")
    ? "failed"
    : live && last.state === "running"
      ? "running"
      : "done";
  return (
    <div className={`rounded-lg ${SURFACE}`}>
      <ConversationFoldRow open={open} onToggle={() => setOpen((was) => !was)}>
        <ConversationDot tone={tone} />
        <span className="text-[var(--text-secondary)]">{lookupsLabel(calls, live)}</span>
      </ConversationFoldRow>
      {open && (
        <div className="pb-1 pl-3">
          {calls.map((call) => (
            <ConversationStep key={call.id} item={call} boxed={false} />
          ))}
        </div>
      )}
    </div>
  );
}
