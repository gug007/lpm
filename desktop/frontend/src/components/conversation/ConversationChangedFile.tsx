import { FileText } from "lucide-react";
import type { ChangedFile } from "../../conversation/rows";
import { LineCounts } from "../LineCounts";
import { MONO, ROW_HOVER, useConversationScope } from "./conversationScope";

const ICON_BUTTON =
  "flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] hover:text-[var(--text-primary)]";

// One file a turn changed: its folder before its name, cut from the left when
// the row runs out of room, so two files of one name tell apart. The row opens
// what changed in it; the file itself is the icon at its end.
export function ConversationChangedFile({ file }: { file: ChangedFile }) {
  const { openFile, openDiff, relative } = useConversationScope();
  const path = relative(file.path);
  const cut = path.lastIndexOf("/");
  const folder = cut > 0 ? path.slice(0, cut + 1) : "";
  return (
    <div className={`flex h-8 items-center gap-1 border-t border-[var(--border)] pr-1.5 ${ROW_HOVER}`}>
      <button
        type="button"
        title={`What changed in ${path}`}
        onClick={() => openDiff(file.path)}
        className="flex h-full min-w-0 flex-1 items-center gap-2 pl-3 text-left"
      >
        <span className={`flex min-w-0 flex-1 ${MONO}`}>
          {folder && (
            <span dir="rtl" className="min-w-0 shrink truncate text-[var(--text-muted)]">
              <bdi>{folder}</bdi>
            </span>
          )}
          <span className="shrink-0 text-[var(--text-primary)]">{file.name}</span>
        </span>
        {file.created && (
          <span className="shrink-0 rounded px-1.5 py-px text-[10.5px] font-semibold text-[var(--accent-green-text)] bg-[color-mix(in_srgb,var(--accent-green)_14%,transparent)]">
            New
          </span>
        )}
        <LineCounts
          added={file.added ?? 0}
          removed={file.removed ?? 0}
          className="shrink-0 font-mono text-xs font-semibold"
        />
      </button>
      <button type="button" title="Open file" aria-label={`Open ${path}`} onClick={() => openFile(file.path)} className={ICON_BUTTON}>
        <FileText size={13} aria-hidden="true" />
      </button>
    </div>
  );
}
