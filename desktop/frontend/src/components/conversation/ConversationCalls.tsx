import { memo, type ReactNode } from "react";
import { commandsLabel, lookupsLabel, sameItems } from "../../conversation/rows";
import type { ToolItem } from "../../conversation/types";
import { ConversationMark, markTone } from "./ConversationMark";
import { ConversationFoldRow } from "./ConversationFoldRow";
import { ConversationStep } from "./ConversationStep";
import { ConversationThought } from "./ConversationThought";
import { useConversationState, useFold } from "./conversationScope";

// A run of calls as one line that opens to each: reads and searches ("Read 3
// files, searched twice"), or commands that are over, the way the terminal
// shows them ("Ran 6 commands · 1 failed").
export const ConversationCalls = memo(function ConversationCalls({
  id,
  kind,
  calls,
  aside,
}: {
  id: string;
  kind: "lookups" | "commands";
  calls: ToolItem[];
  aside?: ReactNode;
}) {
  const live = useConversationState((state) => state.live);
  const [open, toggle] = useFold(id);
  const last = calls.findLast((call) => call.what !== "think") ?? calls[0];
  const failed = calls.filter((call) => call.state === "failed" && !call.retried).length;
  const retried = calls.filter((call) => call.retried).length;
  const tone = failed > 0 ? "failed" : last.retried ? "done" : markTone(last.state, live);
  return (
    <div>
      <ConversationFoldRow open={open} onToggle={toggle} aside={aside}>
        <ConversationMark tone={tone} />
        {kind === "lookups" ? (
          <span className="text-[var(--text-secondary)]">{lookupsLabel(calls, live)}</span>
        ) : (
          <>
            <span className="shrink-0 text-[var(--text-secondary)]">{commandsLabel(calls)}</span>
            {failed > 0 && <span className="min-w-0 truncate text-[var(--accent-red-text)]">· {failed} failed</span>}
            {retried > 0 && <span className="min-w-0 truncate text-[var(--text-muted)]">· {retried} retried</span>}
          </>
        )}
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
}, (a, b) => a.kind === b.kind && a.aside === b.aside && sameItems(a.calls, b.calls));
