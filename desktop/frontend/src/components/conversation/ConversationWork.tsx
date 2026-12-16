import type { ReactNode } from "react";
import { formatDuration } from "../../jobsFormat";
import { useCompactChat } from "../../conversation/chatDensity";
import { useDetailedChat } from "../../conversation/chatView";
import { workParts } from "../../conversation/rows";
import type { WorkTally } from "../../conversation/workTally";
import { CalloutRoomContext } from "./calloutRoom";
import { ConversationMark } from "./ConversationMark";
import { ConversationFoldRow, FIRST_LINE } from "./ConversationFoldRow";
import { ConversationWorkPart } from "./ConversationWorkPart";
import { RAIL, SURFACE, useFold } from "./conversationScope";
import { LINE_TONES, StepLineContext } from "./stepLine";

// A finished turn's work behind one line, how long it took and what it came
// to, a part a kind of step, wrapping onto more lines rather than cut short in
// a narrow pane; it opens to the steps and words between the
// prompt and the answer. Steps still failed are counted on it, so a failure never
// folds into a clean-looking turn: quietly where the agent got past them, as most
// are part of how it works, and in red where nothing worked after.
// The compact chat draws the line as a plain one, as it does steps. Steps of a
// turn still going have no time to say; theirs says the lines their edits came to.
// In the detailed chat it's open until it's shut, with no `children` here: what it
// holds is drawn under it as rows of the list (`viewRows`).
export function ConversationWork({
  id,
  work,
  edits,
  children,
}: {
  id: string;
  work: WorkTally & { worked?: number };
  edits?: { added: number; removed: number };
  children?: ReactNode;
}) {
  const [shown, toggle] = useFold(id, useDetailedChat());
  const compact = useCompactChat();
  const allFailed = work.failed > 0 && work.failed === work.steps;
  return (
    <div className={`flex flex-col ${compact ? "gap-0.5" : "gap-2.5"}`}>
      <div className={compact ? "-mx-1.5" : `overflow-hidden rounded-lg ${SURFACE}`}>
        <StepLineContext.Provider value={compact}>
          <ConversationFoldRow open={shown} onToggle={toggle} wraps>
            <span className={FIRST_LINE}>
              <ConversationMark tone={allFailed ? "failed" : "done"} />
            </span>
            {!edits && (
              <span className={`shrink-0 whitespace-nowrap ${compact ? LINE_TONES.subject : "text-[var(--text-secondary)]"}`}>
                {work.worked !== undefined ? `Worked ${formatDuration(work.worked)}` : "Worked"}
              </span>
            )}
            <span className={`flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 ${compact ? LINE_TONES.note : "text-[var(--text-muted)]"}`}>
              {workParts(work).map((part) => (
                <ConversationWorkPart key={part.kind} part={part} lines={part.kind === "edited" ? edits : undefined} />
              ))}
              {work.fixed > 0 && <span className="truncate">{work.fixed} retried</span>}
              {work.failed > 0 && (
                <span className={`truncate ${work.stuck ? "text-[var(--accent-red-text)]" : ""}`}>{work.failed} failed</span>
              )}
            </span>
          </ConversationFoldRow>
        </StepLineContext.Provider>
      </div>
      {shown && children && (
        <div className={RAIL}>
          <CalloutRoomContext.Provider value={false}>{children}</CalloutRoomContext.Provider>
        </div>
      )}
    </div>
  );
}
