import { useEffect, useState } from "react";
import { GitDiffStat, GitStatus } from "../../../bridge/commands";
import type { DiffStat } from "../../hooks/useGitStatus";
import type { GitState } from "../../palette/sources/git";

type Status = Omit<GitState, "diff"> & { isGitRepo: boolean };

// The project's branch and changes, read as the palette opens.
export function usePaletteGit(root: string): GitState | null {
  const [git, setGit] = useState<GitState | null>(null);
  useEffect(() => {
    setGit(null);
    if (!root) return;
    let live = true;
    Promise.all([
      GitStatus(root) as Promise<Status>,
      // A paired computer on an older lpm can't count lines.
      (GitDiffStat(root) as Promise<DiffStat>).catch(() => null),
    ]).then(
      ([status, diff]) => live && status.isGitRepo && setGit({ ...status, diff }),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [root]);
  return git;
}
