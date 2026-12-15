import { useCompactChat } from "../../conversation/chatDensity";
import type { StepEntry, StepJoins } from "../../conversation/rows";
import { stepLines } from "../../conversation/stepLines";
import { ConversationStepEntry } from "./ConversationStepEntry";
import { ConversationThoughtLine } from "./ConversationThoughtLine";
import { HAIRLINE, HAIRLINE_DIVIDE, SURFACE } from "./conversationScope";
import { StepLineContext } from "./stepLine";

// A run of neighbouring steps on one card, a line each, or a line for a run of
// lookups, of commands or of edits. The compact chat draws them as plain lines,
// as the terminal does, each thought at the end of the step it came with. Where
// it `joins` more of the same run, the card goes on.
export function ConversationSteps({ steps, joins }: { steps: StepEntry[]; joins?: StepJoins }) {
  const compact = useCompactChat();
  if (!compact) {
    return (
      <div className={`divide-y overflow-hidden ${cardEdges(joins)} ${HAIRLINE_DIVIDE} ${SURFACE}`}>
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

function cardEdges(joins: StepJoins | undefined): string {
  const { above = false, below = false } = joins ?? {};
  if (!above) return below ? "rounded-t-lg" : "rounded-lg";
  return `border-t ${HAIRLINE} ${below ? "" : "rounded-b-lg"}`;
}
