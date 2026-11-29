import { useEffect, useMemo, useState } from "react";
import { BranchLinks, BranchPulls } from "../../bridge/commands";
import { indexBranchWeb, type BranchLinksInfo, type BranchPull, type BranchWebIndex } from "../branchWeb";

// Where the branch menu's rows live on GitHub or GitLab. The links are read
// again when a prune starts and settles, since it can find a branch deleted
// there.
export function useBranchWeb(projectPath: string, pruning: boolean): BranchWebIndex | null {
  const [links, setLinks] = useState<BranchLinksInfo | null>(null);
  const [pulls, setPulls] = useState<BranchPull[]>([]);

  useEffect(() => {
    let cancelled = false;
    BranchLinks(projectPath)
      .then((next) => { if (!cancelled) setLinks(next); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [projectPath, pruning]);

  useEffect(() => {
    let cancelled = false;
    BranchPulls(projectPath)
      .then((next) => { if (!cancelled) setPulls(next ?? []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [projectPath]);

  return useMemo(() => indexBranchWeb(links, pulls), [links, pulls]);
}
