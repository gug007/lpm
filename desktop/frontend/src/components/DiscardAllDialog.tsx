import { useEffect, useState } from "react";
import { GitChangedFiles, GitDiscardAll, GitFileLineCounts } from "../../bridge/commands";
import type { main } from "../../bridge/models";
import { count } from "../count";
import { DISCARD_KEPT_TEXT, announceDiscard } from "../gitDiscardUndo";
import { toast } from "../notifications/toast";
import { useAppStore } from "../store/app";
import type { FileLines } from "../todoResult";
import { DiscardFileRow } from "./DiscardFileRow";
import { isNewFile, newFilesText } from "./files/discardTarget";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { ConfirmDialog } from "./ui/ConfirmDialog";

// Past this many the list stops helping, and drawing it starts to cost.
const LISTED = 200;

interface DiscardAllDialogProps {
  open: boolean;
  projectName: string;
  projectPath: string;
  onClose: () => void;
  /** After a discard, and after its undo. */
  onChanged: () => void;
}

/** Asks before throwing away a project's uncommitted changes, file by file. */
export function DiscardAllDialog({ open, projectName, projectPath, onClose, onChanged }: DiscardAllDialogProps) {
  const project = useAppStore((s) => displayNameForProjectName(projectName, s.projects));
  const [files, setFiles] = useState<main.ChangedFile[] | null>(null);
  const [lines, setLines] = useState<Map<string, FileLines>>(new Map());
  const [discarding, setDiscarding] = useState(false);

  useEffect(() => {
    if (!open || !projectPath) return;
    let cancelled = false;
    setFiles(null);
    setLines(new Map());
    (GitChangedFiles(projectPath) as Promise<main.ChangedFile[] | null>).then(
      (list) => !cancelled && setFiles(list ?? []),
      () => {},
    );
    (GitFileLineCounts(projectPath) as Promise<FileLines[] | null>).then(
      (list) => !cancelled && setLines(new Map((list ?? []).map((f) => [f.path, f]))),
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [open, projectPath]);

  const discard = async () => {
    setDiscarding(true);
    try {
      const kept = await GitDiscardAll(projectPath);
      announceDiscard(projectPath, kept, "Discarded all changes", onChanged);
      onChanged();
      onClose();
    } catch (err) {
      toast.error(`Discard failed: ${err}`);
    } finally {
      setDiscarding(false);
    }
  };

  const known = files !== null && files.length > 0;
  const what = known ? count(files.length, "file", "files") : "";
  return (
    <ConfirmDialog
      open={open}
      title={known ? `Discard changes to ${what} in ${project}?` : `Discard all changes in ${project}?`}
      variant="destructive"
      confirmLabel={known ? `Discard ${what}` : "Discard all"}
      disabled={discarding}
      confirmDisabled={files?.length === 0}
      widthClassName="w-[420px]"
      body={
        <>
          {known && (
            <ul
              tabIndex={0}
              aria-label="Files to discard"
              className="mb-3 max-h-60 overflow-y-auto rounded-lg border border-[var(--border)] py-1 outline-none focus-visible:border-[var(--text-muted)]"
            >
              {files.slice(0, LISTED).map((file) => (
                <DiscardFileRow key={file.path} file={file} lines={lines.get(file.path)} />
              ))}
              {files.length > LISTED && (
                <li className="px-2.5 py-1 text-xs text-[var(--text-muted)]">
                  and {count(files.length - LISTED, "more file", "more files")}
                </li>
              )}
            </ul>
          )}
          {files?.length === 0 ? (
            "There are no changes to discard."
          ) : (
            <>
              {files && newFilesText(files.length, files.filter(isNewFile).length)}
              {DISCARD_KEPT_TEXT}
            </>
          )}
        </>
      }
      onCancel={onClose}
      onConfirm={() => void discard()}
    />
  );
}
