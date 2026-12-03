import { useMemo, type ReactNode } from "react";
import { formatDuration } from "../../jobsFormat";
import { failedLabel } from "../../conversation/failures";
import { workParts, type StepEntry, type TurnWork } from "../../conversation/rows";
import { ConversationMark } from "./ConversationMark";
import { ConversationFoldRow } from "./ConversationFoldRow";
import { ConversationSteps } from "./ConversationSteps";
import { ConversationWorkPart } from "./ConversationWorkPart";
import { HAIRLINE, SURFACE, useFold } from "./conversationScope";

// A finished turn's work behind one line, how long it took and what it came
// to, a part a kind of step; it opens to the steps and words between the
// prompt and the answer. A step still failed when the turn ended shows under
// the line while it's shut, so a failure never folds into a clean-looking turn.
export function ConversationWork({ id, work, children }: { id: string; work: TurnWork; children: ReactNode }) {
  const [shown, toggle] = useFold(id);
  const failed = failedLabel(work);
  const failedSteps = useMemo<StepEntry[]>(
    () => work.failed.map((item) => ({ kind: "tool", id: item.id, item })),
    [work.failed],
  );
  return (
    <div className="flex flex-col gap-2.5">
      <div className={`overflow-hidden rounded-lg ${SURFACE}`}>
        <ConversationFoldRow open={shown} onToggle={toggle}>
          <ConversationMark tone={failed.open ? "failed" : "done"} />
          <span className="shrink-0 text-[var(--text-secondary)]">
            {work.worked !== undefined ? `Worked ${formatDuration(work.worked)}` : "Worked"}
          </span>
          <span className="flex min-w-0 items-center gap-2.5 overflow-hidden whitespace-nowrap text-[var(--text-muted)]">
            {workParts(work).map((part) => (
              <ConversationWorkPart key={part.kind} part={part} />
            ))}
            {failed.fixed && <span className="truncate">{failed.fixed}</span>}
            {failed.open && <span className="truncate text-[var(--accent-red-text)]">{failed.open}</span>}
          </span>
        </ConversationFoldRow>
      </div>
      {shown ? (
        <div className={`ml-1.5 flex flex-col gap-2.5 border-l pl-3 ${HAIRLINE}`}>{children}</div>
      ) : (
        failedSteps.length > 0 && <ConversationSteps steps={failedSteps} />
      )}
    </div>
  );
}
