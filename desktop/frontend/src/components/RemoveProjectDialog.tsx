import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";
import { DeleteCopyDialog } from "./DeleteCopyDialog";
import { projectDisplayName } from "./ProjectNameDisplay";
import { COPIES_DIALOG_WIDTH, RemoveWithCopiesBody } from "./RemoveWithCopiesBody";
import { ConfirmDialog } from "./ui/ConfirmDialog";

interface RemoveProjectDialogProps {
  project: ProjectInfo;
  onClose: () => void;
}

// Asks before a project leaves lpm, and removes it: a copy with its folder, an
// original with its copies.
export function RemoveProjectDialog({ project, onClose }: RemoveProjectDialogProps) {
  const projects = useAppStore((s) => s.projects);
  const removing = useAppStore((s) => s.removingNames);
  const removeProject = useAppStore((s) => s.removeProject);
  const removeProjectCascade = useAppStore((s) => s.removeProjectCascade);
  const parent = project.parentName ? projects.find((p) => p.name === project.parentName) : undefined;
  const label = projectDisplayName(project, parent);

  if (project.parentName) return <DeleteCopyDialog key={project.name} copy={project} label={label} onClose={onClose} />;

  const copies = projects.filter((p) => p.parentName === project.name && !removing.has(p.name));
  const remove = copies.length > 0 ? removeProjectCascade : removeProject;
  return (
    <ConfirmDialog
      open
      title={
        copies.length > 0
          ? `Delete project and ${copies.length} duplicate${copies.length === 1 ? "" : "s"}`
          : "Remove project"
      }
      variant="destructive"
      confirmLabel={copies.length > 0 ? "Delete" : "Remove"}
      confirmText={label || undefined}
      widthClassName={copies.length > 0 ? COPIES_DIALOG_WIDTH : undefined}
      body={
        copies.length > 0 ? (
          <RemoveWithCopiesBody project={project} copies={copies} />
        ) : (
          <>
            Remove <span className="font-medium text-[var(--text-primary)]">{label}</span> from lpm? This stops any
            running session and removes the project entry.
            {!project.folderGone && " Your source folder stays on disk, so you can add it back anytime."}
          </>
        )
      }
      onCancel={onClose}
      onConfirm={() => {
        void remove(project.name);
        onClose();
      }}
    />
  );
}
