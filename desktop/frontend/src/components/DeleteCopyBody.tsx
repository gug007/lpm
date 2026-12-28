import type { ReactNode } from "react";
import type { CopyCheck } from "../copyCheck";
import { useCopyCleanup } from "../hooks/useCopyCleanup";
import type { ProjectInfo } from "../types";
import { worktreeBranch } from "../unsavedWork";
import { CopyActivityNote } from "./CopyActivityNote";
import { UnsavedWorkNotes } from "./UnsavedWorkNotes";

interface DeleteCopyBodyProps {
  project: ProjectInfo;
  label: string;
  // What the project it was made from is called.
  original: string;
  check: CopyCheck | undefined;
  // The check has taken so long that Delete no longer waits for it.
  overdue: boolean;
  keepsBranch: boolean;
  onReview: () => void;
  // The choice of what happens to a worktree's branch.
  children?: ReactNode;
}

// The confirm text for deleting a duplicate or worktree, warning about work
// that lives only in that copy.
export function DeleteCopyBody({
  project,
  label,
  original,
  check,
  overdue,
  keepsBranch,
  onReview,
  children,
}: DeleteCopyBodyProps) {
  const cleanup = useCopyCleanup(project.name);
  return (
    <>
      Delete <span className="font-medium text-[var(--text-primary)]">{label}</span>?{" "}
      {!project.worktree ? (
        "Its folder and everything inside is permanently deleted from disk."
      ) : keepsBranch ? (
        "Its worktree folder and everything inside it are permanently deleted."
      ) : (
        <>
          Its worktree folder, everything inside it, and its branch{" "}
          <span className="font-mono text-[12px] text-[var(--text-primary)]">
            {worktreeBranch(project)}
          </span>{" "}
          are permanently deleted.
        </>
      )}{" "}
      This can't be undone.
      {cleanup && (
        <p className="mt-2 break-words text-[12px] text-[var(--text-muted)]">
          Its cleanup script runs first: <span className="font-mono">{cleanup}</span>
        </p>
      )}
      <CopyActivityNote copy={project} />
      <UnsavedWorkNotes check={check} original={original} overdue={overdue} onReview={onReview} />
      {children}
    </>
  );
}
