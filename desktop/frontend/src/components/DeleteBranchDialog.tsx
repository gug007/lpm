import { BranchLossNote } from "./BranchLossNote";
import { ConfirmDialog } from "./ui/ConfirmDialog";

interface DeleteBranchDialogProps {
  projectPath: string;
  // The branch to delete, null while there is nothing to ask.
  branch: string | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteBranchDialog({ projectPath, branch, busy, onCancel, onConfirm }: DeleteBranchDialogProps) {
  return (
    <ConfirmDialog
      open={branch !== null}
      title="Delete branch"
      variant="destructive"
      confirmLabel="Delete"
      disabled={busy}
      body={
        <>
          Delete local branch <span className="break-words font-medium text-[var(--text-primary)]">{branch}</span>?
          {branch !== null && <BranchLossNote projectPath={projectPath} branch={branch} />}
        </>
      }
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
