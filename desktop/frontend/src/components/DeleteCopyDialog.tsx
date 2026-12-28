import { useState } from "react";
import { isSettled, keepingBranch, savedByBranch } from "../copyCheck";
import { useCopyChecks } from "../hooks/useCopyChecks";
import { useDelayedFlag } from "../hooks/useDelayedFlag";
import { useAppStore } from "../store/app";
import type { ProjectInfo } from "../types";
import { DeleteCopyBody } from "./DeleteCopyBody";
import { KeepBranchBox } from "./KeepBranchBox";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { TodoReviewModal, requestTodoReview, useForgetClosedReview } from "./todos/TodoReviewModal";
import { ConfirmDialog } from "./ui/ConfirmDialog";

// How long Delete waits for a check that doesn't end.
const LONGEST_CHECK_MS = 10_000;

interface DeleteCopyDialogProps {
  copy: ProjectInfo;
  label: string;
  onClose: () => void;
}

// Asks before a duplicate or worktree is deleted, and deletes it. Delete waits
// until it's known what would be lost.
export function DeleteCopyDialog({ copy, label, onClose }: DeleteCopyDialogProps) {
  const removeProject = useAppStore((s) => s.removeProject);
  const original = useAppStore((s) => displayNameForProjectName(copy.parentName ?? "", s.projects));
  const { checks, look } = useCopyChecks([copy]);
  const [keeps, setKeeps] = useState<boolean | null>(null);
  const [reviewing, setReviewing] = useState(false);
  useForgetClosedReview(reviewing ? copy.root : null);

  const check = checks.get(copy.root);
  const settled = isSettled(check);
  const overdue = useDelayedFlag(!settled, LONGEST_CHECK_MS);
  const checking = !settled && !overdue;
  const saved = savedByBranch(check);
  const { branch, branchIn } = check?.work?.onlyHere ?? {};
  const keepsBranch = !!branch && (keeps ?? saved > 0);

  return (
    <>
      <ConfirmDialog
        open
        title={copy.worktree ? "Delete worktree" : "Delete duplicate"}
        body={
          <DeleteCopyBody
            project={copy}
            label={label}
            original={original}
            check={check && keepsBranch ? keepingBranch(check) : check}
            overdue={!checking}
            keepsBranch={keepsBranch}
            onReview={() => {
              requestTodoReview();
              setReviewing(true);
            }}
          >
            {branch && (
              <KeepBranchBox
                branch={branch}
                keeper={branchIn ?? original}
                commits={saved}
                checked={keepsBranch}
                onChange={setKeeps}
              />
            )}
          </DeleteCopyBody>
        }
        confirmLabel={checking ? "Checking…" : "Delete"}
        confirmDisabled={checking}
        variant="destructive"
        onCancel={onClose}
        onConfirm={() => {
          onClose();
          void removeProject(copy.name, keepsBranch);
        }}
      />
      {reviewing && (
        <TodoReviewModal
          projectName={copy.name}
          projectRoot={copy.root}
          title={`Changes in ${label}`}
          zIndexClassName="z-[70]"
          onClose={() => {
            setReviewing(false);
            look(copy.root);
          }}
        />
      )}
    </>
  );
}
