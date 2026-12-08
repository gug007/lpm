import { useContext } from "react";
import { filesTotal, type StepEntry } from "../../conversation/rows";
import { callsOf } from "../../conversation/stepsOver";
import { tally } from "../../conversation/workTally";
import { ConversationSteps } from "./ConversationSteps";
import { ConversationWork } from "./ConversationWork";
import { ConversationKeptContext, stepKey, thoughtKey } from "./useKept";

// A run of steps in the conversation's list: its card, or one line for what it
// came to once the agent has written past it in the turn it's on. A run with a
// step the reader has open stays as it is, rather than shut on what they read.
export function ConversationStepsRow({ id, steps, over }: { id: string; steps: StepEntry[]; over?: true }) {
  const kept = useContext(ConversationKeptContext);
  const card = <ConversationSteps steps={steps} />;
  if (!over || (kept && !kept.has(id) && opened(steps, kept))) return card;
  const calls = callsOf(steps);
  const edits = calls.filter((call) => call.what === "edit" && call.state === "done");
  return (
    <ConversationWork
      id={id}
      work={tally(calls)}
      edits={{ added: filesTotal(edits, "added"), removed: filesTotal(edits, "removed") }}
    >
      {card}
    </ConversationWork>
  );
}

const opened = (steps: StepEntry[], kept: Map<string, boolean>) =>
  steps.some((entry) => kept.get(entry.id)) ||
  callsOf(steps).some((call) => kept.get(stepKey(call.id)) || kept.get(thoughtKey(call.id)));
