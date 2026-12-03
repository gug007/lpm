import { Clock, GitCompare } from "lucide-react";
import { formatDuration } from "../../jobsFormat";
import { count } from "../../count";
import { filesTotal, type TurnEnd } from "../../conversation/rows";
import { LineCounts } from "../LineCounts";
import { ConversationChangedFile } from "./ConversationChangedFile";
import { LINK_BUTTON, PILL_BUTTON, SURFACE, useConversationScope } from "./conversationScope";
import { useKept } from "./useKept";

const FOLD_FILES = 5;

// Under a finished turn: how long the agent worked, and the files it changed.
export function ConversationTurnEnd({ id, end }: { id: string; end: TurnEnd }) {
  const { reviewChanges } = useConversationScope();
  const [all, setAll] = useKept(id);
  const files = end.files ?? [];
  const shown = all ? files : files.slice(0, FOLD_FILES);
  return (
    <div className="flex flex-col gap-2">
      {end.worked !== undefined && (
        <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
          <Clock size={13} aria-hidden="true" />
          Worked {formatDuration(end.worked)}
        </p>
      )}
      {files.length > 0 && (
        <div className={`overflow-hidden rounded-xl ${SURFACE}`}>
          <div className="flex h-9 items-center gap-2 px-3 text-[13px] font-semibold text-[var(--text-primary)]">
            {count(files.length, "file", "files")} changed
            <LineCounts
              added={filesTotal(files, "added")}
              removed={filesTotal(files, "removed")}
              className="ml-auto font-mono text-xs font-semibold"
            />
          </div>
          {shown.map((file) => (
            <ConversationChangedFile key={file.path} file={file} />
          ))}
          <div className="flex items-center gap-3 border-t border-[var(--border)] px-3 py-2">
            <button
              type="button"
              onClick={reviewChanges}
              className={PILL_BUTTON}
            >
              <GitCompare size={13} aria-hidden="true" />
              Review changes
            </button>
            {files.length > FOLD_FILES && (
              <button
                type="button"
                onClick={() => setAll(!all)}
                className={LINK_BUTTON}
              >
                {all ? "Show less" : `Show all ${files.length} files`}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
