import { useEffect, useState } from "react";
import { BranchLoss } from "../../bridge/commands";
import type { BranchLossInfo } from "../../bridge/commands";
import { relativeAgo } from "../relativeTime";

interface BranchLossNoteProps {
  projectPath: string;
  branch: string;
}

/** What deleting a branch would lose: its commits that are nowhere else, or
 *  where all of them also are. */
export function BranchLossNote({ projectPath, branch }: BranchLossNoteProps) {
  const [loss, setLoss] = useState<BranchLossInfo | "unknown" | null>(null);

  useEffect(() => {
    let live = true;
    setLoss(null);
    BranchLoss(projectPath, branch).then(
      (found) => live && setLoss(found ?? "unknown"),
      () => live && setLoss("unknown"),
    );
    return () => {
      live = false;
    };
  }, [projectPath, branch]);

  return (
    <div
      aria-live="polite"
      className="mt-2.5 rounded-lg border border-[var(--border)] px-2.5 py-2 text-[12px] leading-[17px] text-[var(--text-muted)]"
    >
      {loss === null ? (
        "Checking for commits that are only here…"
      ) : loss === "unknown" ? (
        "This removes it even if it has unmerged commits."
      ) : loss.count > 0 ? (
        <>
          <p className="text-[var(--accent-red-text)]">
            {loss.count === 1
              ? "1 commit is only on this branch and would be lost."
              : `${loss.count} commits are only on this branch and would be lost.`}
          </p>
          <p className="mt-0.5 break-words">
            {loss.count === 1 ? "" : "Newest: "}
            {loss.newestSubject}, {relativeAgo(loss.newestDate)}
          </p>
        </>
      ) : loss.alsoOn ? (
        <>Everything on it is already in {loss.alsoOn}</>
      ) : (
        "No commits would be lost."
      )}
    </div>
  );
}
