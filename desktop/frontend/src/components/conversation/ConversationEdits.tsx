import { memo, type ReactNode } from "react";
import { count } from "../../count";
import { filesTotal, sameItems } from "../../conversation/rows";
import type { ToolItem } from "../../conversation/types";
import { LineCounts } from "../LineCounts";
import { ConversationFoldRow } from "./ConversationFoldRow";
import { ConversationMark } from "./ConversationMark";
import { ConversationStep } from "./ConversationStep";
import { useFold } from "./conversationScope";
import { useStepTones } from "./stepLine";

// Edits made one after another in a finished turn, as one line: "Edited 5
// files +24 −2". The turn's end lists the files; this opens to the edits.
export const ConversationEdits = memo(function ConversationEdits({
  id,
  calls,
  aside,
}: {
  id: string;
  calls: ToolItem[];
  aside?: ReactNode;
}) {
  const [open, toggle] = useFold(id);
  const tones = useStepTones();
  const files = new Set(calls.map((call) => call.path ?? call.id)).size;
  const added = filesTotal(calls, "added");
  const removed = filesTotal(calls, "removed");
  return (
    <div>
      <ConversationFoldRow open={open} onToggle={toggle} aside={aside}>
        <ConversationMark tone="done" />
        <span className={tones.lead}>Edited {count(files, "file", "files")}</span>
        {(added > 0 || removed > 0) && (
          <LineCounts added={added} removed={removed} className="shrink-0 font-mono text-xs font-semibold" />
        )}
      </ConversationFoldRow>
      {open && (
        <div className="pb-1 pl-3">
          {calls.map((call) => (
            <ConversationStep key={call.id} item={call} />
          ))}
        </div>
      )}
    </div>
  );
}, (a, b) => a.aside === b.aside && sameItems(a.calls, b.calls));
