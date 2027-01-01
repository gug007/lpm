import { ChevronRight, FileText } from "lucide-react";
import type { ChangedFile } from "../../conversation/rows";
import { LineCounts } from "../LineCounts";
import { ConversationChangedFileEdit } from "./ConversationChangedFileEdit";
import { ConversationUndoFile } from "./ConversationUndoFile";
import { editLine } from "./editLine";
import { ICON_BUTTON, LINK_BUTTON, MONO, ROW_HOVER, useConversationScope } from "./conversationScope";
import { useKept } from "./useKept";

const TAG = "shrink-0 rounded px-1.5 py-px text-[10.5px] font-semibold";

// One file a turn changed: its folder before its name, cut from the left when
// the row runs out of room, so two files of one name tell apart. The row opens
// what the turn's edits did to it right under it, read only then; the file
// itself is the icon at its end, and `undo` beside it takes back what the turn did
// to this file alone.
export function ConversationChangedFile({
  id,
  file,
  undo,
}: {
  id: string;
  file: ChangedFile;
  undo?: { checking: boolean; start: (file: ChangedFile) => void };
}) {
  const { openFile, openDiff, relative, projectName, session } = useConversationScope();
  const [open, setOpen] = useKept(`${id}:${file.path}`);
  const path = relative(file.path);
  const cut = path.lastIndexOf("/");
  const folder = cut > 0 ? path.slice(0, cut + 1) : "";
  const edits = file.edits ?? [];
  const folds = edits.length > 0;
  // Its newest edit's lines are still where that says.
  const newest = edits[edits.length - 1];
  const openAtChange = async () =>
    openFile(file.path, newest && !file.undone && !file.created ? await editLine(projectName, session, newest) : undefined);
  return (
    <div className="border-t border-[var(--border)]">
      <div className={`group/file flex h-8 items-center gap-1 pr-1.5 ${ROW_HOVER}`}>
        <button
          type="button"
          title={`What changed in ${path}`}
          aria-expanded={folds ? open : undefined}
          onClick={() => (folds ? setOpen(!open) : openDiff(file.path))}
          className="flex h-full min-w-0 flex-1 items-center gap-2 pl-3 text-left"
        >
          {folds && (
            <ChevronRight
              size={12}
              aria-hidden="true"
              className={`-ml-1 shrink-0 text-[var(--text-muted)] transition-transform ${open ? "rotate-90" : ""}`}
            />
          )}
          <span className={`flex min-w-0 flex-1 ${MONO}`}>
            {folder && (
              <span dir="rtl" className="min-w-0 shrink truncate text-[var(--text-muted)]">
                <bdi>{folder}</bdi>
              </span>
            )}
            <span className="shrink-0 text-[var(--text-primary)]">{file.name}</span>
          </span>
          {file.undone ? (
            <span className={`${TAG} bg-[color-mix(in_srgb,var(--text-primary)_8%,transparent)] text-[var(--text-secondary)]`}>
              Undone
            </span>
          ) : (
            file.created && (
              <span className={`${TAG} bg-[color-mix(in_srgb,var(--accent-green)_14%,transparent)] text-[var(--accent-green-text)]`}>
                New
              </span>
            )
          )}
          <LineCounts
            added={file.added ?? 0}
            removed={file.removed ?? 0}
            className={`shrink-0 font-mono text-xs font-semibold ${file.undone ? "opacity-50" : ""}`}
          />
        </button>
        {undo && !file.undone && (
          <ConversationUndoFile path={path} checking={undo.checking} onUndo={() => undo.start(file)} />
        )}
        <button type="button" title="Open file" aria-label={`Open ${path}`} onClick={() => void openAtChange()} className={`flex ${ICON_BUTTON}`}>
          <FileText size={13} aria-hidden="true" />
        </button>
      </div>
      {folds && open && (
        <div className="flex min-w-0 flex-col gap-2 px-3 pb-3 pt-1">
          {edits.map((edit) => (
            <ConversationChangedFileEdit key={edit} id={edit} path={file.path} />
          ))}
          <button type="button" onClick={() => openDiff(file.path)} className={`self-start ${LINK_BUTTON}`}>
            Open diff
          </button>
        </div>
      )}
    </div>
  );
}
