import { DISCARD_KEPT_TEXT } from "../../gitDiscardUndo";
import { basename } from "../../path";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { deletesFile, type DiscardTarget } from "./discardTarget";

interface FilesDiscardDialogProps {
  target: DiscardTarget | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  zIndexClassName?: string;
}

// What discarding a folder's changes does to its new files.
function addedText({ paths, added }: DiscardTarget): string {
  if (added === 0) return "";
  if (added < paths.length) return `${added} of them ${added === 1 ? "is new and" : "are new and"} will be deleted. `;
  if (added === 1) return "It is new and will be deleted. ";
  return `${added === 2 ? "Both" : `All ${added}`} are new and will be deleted. `;
}

export function FilesDiscardDialog({
  target,
  busy,
  onCancel,
  onConfirm,
  zIndexClassName,
}: FilesDiscardDialogProps) {
  const count = target?.paths.length ?? 0;
  const deletes = !!target && deletesFile(target);
  const path = <span className="break-words font-mono text-[var(--text-primary)]">{target?.path}</span>;
  return (
    <ConfirmDialog
      open={target !== null}
      title={deletes ? `Delete ${basename(target.path)}?` : "Discard changes"}
      variant="destructive"
      confirmLabel={deletes ? "Delete file" : "Discard"}
      disabled={busy}
      zIndexClassName={zIndexClassName}
      body={
        <span>
          {deletes ? (
            <>{path} is a new file, so discarding it deletes it. </>
          ) : target?.isDir ? (
            <>
              Discard changes to {count} file{count !== 1 ? "s" : ""} in {path}? {addedText(target)}
            </>
          ) : (
            <>Discard changes to {path}? </>
          )}
          {DISCARD_KEPT_TEXT}
        </span>
      }
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
