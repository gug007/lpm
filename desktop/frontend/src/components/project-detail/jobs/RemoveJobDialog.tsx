import { useEffect, useState } from "react";
import { ConfirmDialog } from "../../ui/ConfirmDialog";
import { displayNameForProjectName } from "../../ProjectNameDisplay";
import { jobScopePhrase, type JobInfo } from "../../../jobsFormat";
import { RemoveCopiesCheckbox } from "./RemoveCopiesCheckbox";
import type { ProjectInfo } from "../../../types";

interface RemoveJobDialogProps {
  removing: { project: string; job: JobInfo } | null;
  projects: ProjectInfo[];
  // The job has a run alive (in any project, for a global job) — its copies
  // can't be removed out from under it.
  running: boolean;
  onCancel: () => void;
  onConfirm: (deleteCopies: boolean) => void;
}

export function RemoveJobDialog({
  removing,
  projects,
  running,
  onCancel,
  onConfirm,
}: RemoveJobDialogProps) {
  const [deleteCopies, setDeleteCopies] = useState(false);
  useEffect(() => setDeleteCopies(false), [removing]);
  const removeScope = removing
    ? jobScopePhrase(removing.job, (name) =>
        displayNameForProjectName(name, projects),
      )
    : "";
  return (
    <ConfirmDialog
      open={removing !== null}
      title="Remove automation?"
      body={
        <>
          Remove{" "}
          <span className="font-medium text-[var(--text-primary)]">
            {removing?.job.label || removing?.job.id}
          </span>
          {removeScope ? ` ${removeScope}` : ""}, along with its run history.
          This cannot be undone.
          {removing?.job.duplicate && (
            <RemoveCopiesCheckbox
              checked={deleteCopies}
              running={running}
              onChange={setDeleteCopies}
            />
          )}
        </>
      }
      confirmLabel="Remove"
      variant="destructive"
      onCancel={onCancel}
      onConfirm={() => onConfirm(deleteCopies && !running)}
    />
  );
}
