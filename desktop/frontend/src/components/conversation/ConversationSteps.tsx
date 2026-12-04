import { useCompactChat } from "../../conversation/chatDensity";
import type { StepEntry } from "../../conversation/rows";
import { stepLines } from "../../conversation/stepLines";
import { ConversationStepEntry } from "./ConversationStepEntry";
import { ConversationThoughtLine } from "./ConversationThoughtLine";
import { HAIRLINE_DIVIDE, SURFACE } from "./conversationScope";
import { StepLineContext } from "./stepLine";

// A run of neighbouring steps on one card, a line each, or a line for a run of
// lookups, of commands or of edits. The compact chat draws them as plain lines,
// as the terminal does, each thought at the end of the step it came with.
export function ConversationSteps({ steps }: { steps: StepEntry[] }) {
  const compact = useCompactChat();
  if (!compact) {
    return (
      <div className={`divide-y overflow-hidden rounded-lg ${HAIRLINE_DIVIDE} ${SURFACE}`}>
        {steps.map((entry) => (
          <ConversationStepEntry key={entry.id} entry={entry} />
        ))}
      </div>
    );
  }
  return (
    <StepLineContext.Provider value={true}>
      {/* Out by a line's padding, so the steps' marks line up with the words. */}
      <div className="-mx-1.5 flex flex-col">
        {stepLines(steps).map(({ entry, thought }) =>
          thought ? (
            <ConversationThoughtLine key={entry.id} entry={entry} thought={thought} />
          ) : (
            <ConversationStepEntry key={entry.id} entry={entry} />
          ),
        )}
      </div>
    </StepLineContext.Provider>
  );
}
