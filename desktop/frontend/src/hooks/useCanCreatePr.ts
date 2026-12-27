import { useEffect, useState } from "react";
import { GitDefaultBranch, GitLogBranch } from "../../bridge/commands";
import type { main } from "../../bridge/models";
import { forgeWords, useGitHost, type ForgeWords } from "../gitForge";
import { isMergeOpen } from "../mergeOpen";
import { useBranchPr } from "../store/branchPr";

async function hasOwnCommits(projectPath: string, branch: string): Promise<boolean> {
  const base = (await GitDefaultBranch(projectPath)) as string;
  if (!base || base === branch) return false;
  const log = (await GitLogBranch(projectPath, base)) as unknown[] | null;
  return !!log?.length;
}

/** The host's words for a pull request once this branch is ready for one: all
 *  of it pushed, with commits the main branch lacks, and none made for it yet.
 *  Null otherwise. */
export function useCanCreatePr(
  projectPath: string,
  status: main.GitStatus | null,
  active: boolean,
): ForgeWords | null {
  const branch: string = status && !status.detached ? status.branch : "";
  const looked = useBranchPr((s) => {
    const entry = s.entries[projectPath];
    return entry?.branch === branch && !entry.pr;
  });
  const ready = !!branch && looked && status.hasUpstream && status.ahead === 0 && !isMergeOpen(status);
  const host = useGitHost(projectPath, active && ready);
  const [withCommits, setWithCommits] = useState<string | null>(null);

  useEffect(() => {
    if (!active || !ready) return;
    let live = true;
    hasOwnCommits(projectPath, branch)
      .catch(() => false)
      .then((own) => live && setWithCommits(own ? branch : null));
    return () => {
      live = false;
    };
  }, [projectPath, branch, ready, active]);

  return ready && host?.cliFound && withCommits === branch ? forgeWords(host.kind) : null;
}
