import { useState } from "react";
import { CopyMergeIntoOriginal } from "../../bridge/commands";
import { mergeIntoText, staysText } from "../copyMerge";
import type { CopyMergeTarget } from "../hooks/useCopyMerge";
import { toast } from "../notifications/toast";
import { useAppStore } from "../store/app";
import { DeleteCopyDialog } from "./DeleteCopyDialog";
import { MergeBranchDialog } from "./MergeBranchDialog";
import { displayNameForProjectName } from "./ProjectNameDisplay";
import { ConfirmDialog } from "./ui/ConfirmDialog";

const NEXT_STEPS_MS = 30_000;

interface CopyMergeDialogsProps {
  target: CopyMergeTarget;
  open: boolean;
  onClose: () => void;
  onChanged: () => void;
}

/** Merging a copy into its original: the question, the conflicts it can stop at,
 *  and deleting the copy once its work is there. */
export function CopyMergeDialogs({ target, open, onClose, onChanged }: CopyMergeDialogsProps) {
  const { copy, original, label, look } = target;
  const copyLabel = useAppStore((s) => displayNameForProjectName(copy.name, s.projects));
  const [merging, setMerging] = useState(false);
  const [conflicts, setConflicts] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const item = copy.worktree ? "worktree" : "copy";
  const stays = look && staysText(look, item);

  const merged = () => {
    toast.success(`Merged ${copyLabel} into ${label}`, {
      description: stays ?? undefined,
      duration: NEXT_STEPS_MS,
      actions: [
        { label: `Open ${label}`, onClick: () => useAppStore.getState().selectProject(original.name) },
        { label: `Delete ${item}`, onClick: () => setDeleting(true) },
      ],
    });
  };

  const merge = async () => {
    setMerging(true);
    try {
      const ended = await CopyMergeIntoOriginal(copy.name);
      onChanged();
      if (ended === "conflicts") setConflicts(true);
      else merged();
    } catch (err) {
      toast.error(`Couldn't merge into ${label}: ${err}`);
    } finally {
      setMerging(false);
      onClose();
    }
  };

  return (
    <>
      <ConfirmDialog
        open={open && !!look}
        title={`Merge into ${label}`}
        body={
          look && (
            <>
              <p className="[overflow-wrap:anywhere]">{mergeIntoText(look, label, item)}</p>
              {stays && !look.open && <p className="mt-2 text-[var(--accent-amber-text)]">{stays}</p>}
            </>
          )
        }
        confirmLabel={merging ? "Merging…" : "Merge"}
        disabled={merging}
        confirmDisabled={!!look?.open}
        widthClassName="w-[400px]"
        onCancel={() => !merging && onClose()}
        onConfirm={() => void merge()}
      />
      <MergeBranchDialog
        open={conflicts}
        projectName={original.name}
        projectPath={original.root}
        currentBranch={look?.into ?? ""}
        branches={[]}
        mergeOpen
        onClose={() => setConflicts(false)}
        onMerged={onChanged}
        onFinished={merged}
      />
      {deleting && <DeleteCopyDialog copy={copy} label={copyLabel} onClose={() => setDeleting(false)} />}
    </>
  );
}
