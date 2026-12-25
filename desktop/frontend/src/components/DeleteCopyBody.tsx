import { worktreeBranch } from "../unsavedWork";
import { useCopyChecks } from "../hooks/useCopyChecks";
import { useCopyCleanup } from "../hooks/useCopyCleanup";
import type { ProjectInfo } from "../types";
import { UnsavedWorkNotes } from "./UnsavedWorkNotes";

interface DeleteCopyBodyProps {
  project: ProjectInfo;
  label: string;
}

// The confirm text for deleting a duplicate or worktree, warning about work
// that lives only in that copy.
export function DeleteCopyBody({ project, label }: DeleteCopyBodyProps) {
  const { checks } = useCopyChecks([project]);
  const cleanup = useCopyCleanup(project.name);

  const name = <span className="font-medium text-[var(--text-primary)]">{label}</span>;
  return (
    <>
      {project.worktree ? (
        <>
          Delete {name}? Its worktree folder, everything inside it, and its branch{" "}
          <span className="font-mono text-[12px] text-[var(--text-primary)]">
            {worktreeBranch(project)}
          </span>{" "}
          are permanently deleted. This can't be undone.
        </>
      ) : (
        <>
          Delete {name}? Its folder and everything inside is permanently deleted from disk.
          This can't be undone.
        </>
      )}
      {cleanup && (
        <p className="mt-2 break-words text-[12px] text-[var(--text-muted)]">
          Its cleanup script runs first: <span className="font-mono">{cleanup}</span>
        </p>
      )}
      <UnsavedWorkNotes check={checks.get(project.root)} />
    </>
  );
}
