import { useState } from "react";
import { checkRowStats } from "../../hooks/useRowStatsPoller";
import { useRowFetchLayout } from "../../hooks/useSidebarRowLayout";
import { useRowStats } from "../../store/rowStats";
import type { ProjectInfo } from "../../types";
import { CommitModal } from "../CommitModal";
import { requestTodoReview, TodoReviewModal, useForgetClosedReview } from "../todos/TodoReviewModal";
import { choiceClass } from "./boardChoice";

interface BoardLaneCommitProps {
  project: ProjectInfo;
  projectLabel: string;
}

/** A finished card's next step while its checkout holds changes: read them
 *  over the board, then commit them, without leaving it. */
export function BoardLaneCommit({ project, projectLabel }: BoardLaneCommitProps) {
  const changed = useRowStats((s) => (s.entries[project.root]?.files ?? 0) > 0);
  const sinceBranch = useRowFetchLayout().changesSince === "branch";
  const [open, setOpen] = useState<"review" | "commit" | null>(null);
  useForgetClosedReview(open === "review" ? project.root : null);
  const recount = () => void checkRowStats(project.root, sinceBranch);
  if (!changed && !open) return null;
  return (
    <>
      <button
        type="button"
        className={choiceClass(false)}
        onClick={() => {
          requestTodoReview();
          setOpen("review");
        }}
      >
        Review
      </button>
      <button type="button" className={choiceClass(true)} onClick={() => setOpen("commit")}>
        Commit
      </button>
      {open === "review" && (
        <TodoReviewModal
          projectName={project.name}
          projectRoot={project.root}
          title={`Changes in ${projectLabel}`}
          onClose={() => {
            setOpen(null);
            recount();
          }}
        />
      )}
      {open === "commit" && (
        <CommitModal
          open
          projectName={project.name}
          projectPath={project.root}
          onClose={() => setOpen(null)}
          onCommitted={recount}
        />
      )}
    </>
  );
}
