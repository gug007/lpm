import type { ReactNode } from "react";
import type { StepEntry } from "../../conversation/rows";
import { ConversationCalls } from "./ConversationCalls";
import { ConversationEdits } from "./ConversationEdits";
import { ConversationStep } from "./ConversationStep";
import { ConversationThought } from "./ConversationThought";

// One line of a run of steps: a call, a thought, or a run of lookups, commands
// or edits as one. `aside` goes at the end of the line.
export function ConversationStepEntry({ entry, aside }: { entry: StepEntry; aside?: ReactNode }) {
  if (entry.kind === "tool") {
    return entry.item.what === "think" ? (
      <ConversationThought item={entry.item} />
    ) : (
      <ConversationStep item={entry.item} aside={aside} />
    );
  }
  if (entry.kind === "edits") return <ConversationEdits id={entry.id} calls={entry.calls} aside={aside} />;
  return <ConversationCalls id={entry.id} kind={entry.kind} calls={entry.calls} aside={aside} />;
}
