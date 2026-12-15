import { Brain } from "lucide-react";
import { useDetailedChat } from "../../conversation/chatView";
import type { StepEntry } from "../../conversation/rows";
import { thoughtTime } from "../../conversation/stepLines";
import type { ToolItem } from "../../conversation/types";
import { ConversationStepEntry } from "./ConversationStepEntry";
import { ConversationThinking } from "./ConversationThinking";
import { ROW_HOVER } from "./conversationScope";
import { LINE_TONES } from "./stepLine";
import { thoughtKey, useKept } from "./useKept";

const CHIP = `flex h-[22px] shrink-0 items-center gap-1 rounded-[5px] px-1.5 text-[12px] ${LINE_TONES.note}`;

// A step with the thought that came with it at the end of its line, "24s"
// beside a brain, which opens to the words when the transcript kept them.
export function ConversationThoughtLine({ entry, thought }: { entry: StepEntry; thought: ToolItem }) {
  const [open, setOpen] = useKept(thoughtKey(thought.id), useDetailedChat());
  const time = thoughtTime(thought.verb);
  const shown = (
    <>
      <Brain size={11} aria-hidden="true" className="shrink-0" />
      {time && <span aria-hidden="true">{time}</span>}
    </>
  );
  const chip = thought.thinking ? (
    <button
      type="button"
      aria-expanded={open}
      aria-label={`${open ? "Hide" : "Show"} thinking · ${thought.verb}`}
      title={thought.verb}
      onClick={() => setOpen(!open)}
      className={`${CHIP} ${ROW_HOVER} hover:text-[var(--text-secondary)]`}
    >
      {shown}
    </button>
  ) : (
    <span className={CHIP} title={thought.verb}>
      {shown}
      <span className="sr-only">{thought.verb}</span>
    </span>
  );
  return (
    <div>
      <ConversationStepEntry entry={entry} aside={chip} />
      {open && thought.thinking && <ConversationThinking text={thought.thinking} />}
    </div>
  );
}
