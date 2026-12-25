import { useAppStore } from "../../../store/app";
import type { ProjectInfo } from "../../../types";
import { DeleteCopyBody } from "../../DeleteCopyBody";
import { ConfirmDialog } from "../../ui/ConfirmDialog";

interface RemoveCopyDialogProps {
  copy: ProjectInfo;
  label: string;
  onClose: () => void;
}

// Deleting the copy an automation waits for, asked and done the way the sidebar
// deletes any copy.
export function RemoveCopyDialog({ copy, label, onClose }: RemoveCopyDialogProps) {
  const removeProject = useAppStore((s) => s.removeProject);
  return (
    <ConfirmDialog
      open
      title={copy.worktree ? "Delete worktree" : "Delete duplicate"}
      body={<DeleteCopyBody project={copy} label={label} />}
      confirmLabel="Delete"
      variant="destructive"
      onCancel={onClose}
      onConfirm={() => {
        onClose();
        void removeProject(copy.name);
      }}
    />
  );
}
