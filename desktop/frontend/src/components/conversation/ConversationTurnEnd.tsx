import { useState } from "react";
import { ChevronRight, Clock, FileText, GitCompare } from "lucide-react";
import { formatDuration } from "../../jobsFormat";
import { count } from "../../count";
import { filesTotal, type TurnEnd } from "../../conversation/rows";
import { LineCounts } from "../LineCounts";
import { LINK_BUTTON, MONO, PILL_BUTTON, ROW_HOVER, SURFACE, useConversationScope } from "./conversationScope";

const FOLD_FILES = 5;

// Under a finished turn: how long the agent worked, and the files it changed.
export function ConversationTurnEnd({ end }: { end: TurnEnd }) {
  const { openFile, reviewChanges } = useConversationScope();
  const [all, setAll] = useState(false);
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
            <button
              key={file.path}
              type="button"
              title={file.path}
              onClick={() => openFile(file.path)}
              className={`flex h-8 w-full items-center gap-2 border-t border-[var(--border)] px-3 text-left ${ROW_HOVER}`}
            >
              <FileText size={13} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
              <span className={`min-w-0 flex-1 truncate text-[var(--text-primary)] ${MONO}`}>{file.name}</span>
              <LineCounts
                added={file.added ?? 0}
                removed={file.removed ?? 0}
                className="shrink-0 font-mono text-xs font-semibold"
              />
              <ChevronRight size={12} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
            </button>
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
                onClick={() => setAll((was) => !was)}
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
