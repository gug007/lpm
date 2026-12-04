import type { StepEntry } from "../../conversation/rows";
import { ConversationCalls } from "./ConversationCalls";
import { ConversationEdits } from "./ConversationEdits";
import { ConversationStep } from "./ConversationStep";
import { ConversationThought } from "./ConversationThought";
import { HAIRLINE_DIVIDE, SURFACE } from "./conversationScope";

// A run of neighbouring steps on one card, a line each, or a line for a run of
// lookups, of commands or of edits.
export function ConversationSteps({ steps }: { steps: StepEntry[] }) {
  return (
    <div className={`divide-y overflow-hidden rounded-lg ${HAIRLINE_DIVIDE} ${SURFACE}`}>
      {steps.map((entry) =>
        entry.kind === "tool" ? (
          entry.item.what === "think" ? (
            <ConversationThought key={entry.id} item={entry.item} />
          ) : (
            <ConversationStep key={entry.id} item={entry.item} />
          )
        ) : entry.kind === "edits" ? (
          <ConversationEdits key={entry.id} id={entry.id} calls={entry.calls} />
        ) : (
          <ConversationCalls key={entry.id} id={entry.id} kind={entry.kind} calls={entry.calls} />
        ),
      )}
    </div>
  );
}
