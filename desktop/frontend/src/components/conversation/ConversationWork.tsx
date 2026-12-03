import { useState, type ReactNode } from "react";
import { formatDuration } from "../../jobsFormat";
import { workLabel, type TurnWork } from "../../conversation/rows";
import { ConversationDot } from "./ConversationDot";
import { ConversationFoldRow } from "./ConversationFoldRow";
import { HAIRLINE, SURFACE, useConversationState } from "./conversationScope";

// A finished turn's work behind one line, how long it took and what it came
// to; it opens to the steps and words between the prompt and the answer.
export function ConversationWork({ work, children }: { work: TurnWork; children: ReactNode }) {
  const { revealed } = useConversationState();
  const [open, setOpen] = useState(false);
  const shown = open || revealed;
  return (
    <div className="flex flex-col gap-2.5">
      <div className={`overflow-hidden rounded-lg ${SURFACE}`}>
        <ConversationFoldRow open={shown} onToggle={() => setOpen(!shown)}>
          <ConversationDot tone="done" />
          <span className="shrink-0 text-[var(--text-secondary)]">
            {work.worked !== undefined ? `Worked ${formatDuration(work.worked)}` : "Worked"}
          </span>
          <span className="min-w-0 truncate text-[var(--text-muted)]">· {workLabel(work)}</span>
        </ConversationFoldRow>
      </div>
      {shown && <div className={`ml-1.5 flex flex-col gap-2.5 border-l pl-3 ${HAIRLINE}`}>{children}</div>}
    </div>
  );
}
