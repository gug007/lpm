import type { Ref } from "react";
import type { MonacoDiffPoolHandle } from "../review/MonacoDiffPoolImpl";
import { FilesAllChanges } from "./FilesAllChanges";
import { FilesBranchEmpty } from "./FilesBranchEmpty";
import { FilesTurnEmpty } from "./FilesTurnEmpty";
import type { useChangesView } from "./useChangesView";

interface FilesReviewStackProps {
  projectRoot: string;
  projectName: string;
  git: ReturnType<typeof useChangesView>;
  zoom: number;
  active: boolean;
  // Scrolls the stack to a file picked in the rail.
  ref: Ref<MonacoDiffPoolHandle>;
  onActiveFileChange: (path: string) => void;
  onSplitFitsChange: (fits: boolean) => void;
}

// The read-only scopes of Changes: what the last turn or the branch changed.
export function FilesReviewStack({
  projectRoot,
  projectName,
  git,
  zoom,
  active,
  ref,
  onActiveFileChange,
  onSplitFitsChange,
}: FilesReviewStackProps) {
  const { stack, ticks } = git;
  if (!stack || stack.files.length === 0) {
    return git.scope === "turn" ? <FilesTurnEmpty turn={git.turn} /> : <FilesBranchEmpty branch={git.branch} />;
  }
  return (
    <div className="h-full">
      <FilesAllChanges
        key={stack.id}
        ref={ref}
        projectRoot={projectRoot}
        files={stack.files}
        mode="base"
        base={stack.base}
        head={stack.head}
        zoom={zoom}
        sideBySide={git.sideBySide}
        wordWrap={git.wordWrap}
        active={active}
        onActiveFileChange={onActiveFileChange}
        onSplitFitsChange={onSplitFitsChange}
        commentsFor={projectName}
        viewed={ticks.viewed}
        changedSinceViewed={ticks.changed}
        onToggleViewed={ticks.toggle}
      />
    </div>
  );
}
