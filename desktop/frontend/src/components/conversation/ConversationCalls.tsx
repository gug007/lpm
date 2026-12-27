import { memo, type ReactNode } from "react";
import { failures } from "../../conversation/failures";
import { commandsLabel, lookupsLabel, sameItems } from "../../conversation/rows";
import type { ToolItem } from "../../conversation/types";
import { useAskedStep } from "../../store/askedStep";
import { ConversationMark, groupTone } from "./ConversationMark";
import { ConversationFoldRow } from "./ConversationFoldRow";
import { ConversationStep } from "./ConversationStep";
import { ConversationThought } from "./ConversationThought";
import { useConversationScope, useConversationState, useFold } from "./conversationScope";
import { useStepTones } from "./stepLine";

// A run of calls as one line that opens to each: reads and searches ("Read 3
// files, searched twice"), or commands that are over, the way the terminal
// shows them ("Ran 6 commands · 1 failed"), in red only when nothing worked after.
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
  const { terminalId = "" } = useConversationScope();
  const live = useConversationState((state) => state.live);
  const [open, toggle] = useFold(id);
  const tones = useStepTones();
  const steps = calls.filter((call) => call.what !== "think");
  const last = steps.at(-1) ?? calls[0];
  const { failed, fixed, stuck } = failures(steps);
  const waits = useAskedStep((state) => live && steps.some((step) => step.id === state.asked[terminalId]));
  const tone = waits ? "waiting" : groupTone(failed, steps.length, last, live);
  return (
    <div>
      <ConversationFoldRow open={open} onToggle={toggle} aside={aside}>
        <ConversationMark tone={tone} />
        <span className={`shrink-0 ${tones.lead}`}>
          {kind === "lookups" ? lookupsLabel(calls, live) : commandsLabel(calls)}
        </span>
        {waits && <span className="shrink-0 text-[var(--accent-amber-text)]">· Waiting for approval</span>}
        {failed > 0 && (
          <span className={`min-w-0 truncate ${stuck ? "text-[var(--accent-red-text)]" : tones.note}`}>· {failed} failed</span>
        )}
        {fixed > 0 && <span className={`min-w-0 truncate ${tones.note}`}>· {fixed} retried</span>}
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
