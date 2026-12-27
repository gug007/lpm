import { useGitStatus } from "../hooks/useGitStatus";
import { isMergeOpen } from "../mergeOpen";
import { CommitModal } from "./CommitModal";
import { DiscardAllDialog } from "./DiscardAllDialog";
import { MergeBranchDialog } from "./MergeBranchDialog";
import { PRModal } from "./PRModal";
import { SwitchBranchModal } from "./SwitchBranchModal";
import { CommitHistoryModal } from "./history/CommitHistoryModal";

export type GitModalKind = "commit" | "pr" | "switch" | "discard" | "merge" | "history";

export interface GitModalTarget {
  name: string;
  path: string;
  kind: GitModalKind;
}

interface ProjectGitModalsProps {
  target: GitModalTarget | null;
  onClose: () => void;
}

export function ProjectGitModals({ target, onClose }: ProjectGitModalsProps) {
  const path = target?.path ?? "";
  const name = target?.name ?? "";
  const gitState = useGitStatus(path);
  const currentBranch = gitState.status?.branch ?? "";

  return (
    <>
      <CommitModal
        open={target?.kind === "commit"}
        projectName={name}
        projectPath={path}
        onClose={onClose}
        onCommitted={gitState.refresh}
      />
      <PRModal
        open={target?.kind === "pr"}
        projectName={name}
        projectPath={path}
        currentBranch={currentBranch}
        onClose={onClose}
        onCreated={gitState.refresh}
      />
      <MergeBranchDialog
        open={target?.kind === "merge"}
        projectName={name}
        projectPath={path}
        currentBranch={currentBranch}
        branches={gitState.branches}
        mergeOpen={isMergeOpen(gitState.status)}
        onClose={onClose}
        onMerged={gitState.refresh}
      />
      <CommitHistoryModal
        open={target?.kind === "history"}
        projectPath={path}
        branch={currentBranch}
        onClose={onClose}
      />
      <SwitchBranchModal
        open={target?.kind === "switch"}
        projectName={name}
        projectPath={path}
        gitState={gitState}
        onClose={onClose}
      />
      <DiscardAllDialog
        open={target?.kind === "discard"}
        projectName={name}
        projectPath={path}
        onClose={onClose}
        onChanged={gitState.refresh}
      />
    </>
  );
}
