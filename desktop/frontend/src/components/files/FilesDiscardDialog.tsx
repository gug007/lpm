import { DISCARD_KEPT_TEXT } from "../../gitDiscardUndo";
import { basename } from "../../path";
import { plural } from "../../projectArchive";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { deletesFile, newFilesText, type DiscardTarget } from "./discardTarget";

interface FilesDiscardDialogProps {
  target: DiscardTarget | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  zIndexClassName?: string;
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
              Discard changes to {plural(count, "file")} in {path}? {newFilesText(count, target.added)}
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
