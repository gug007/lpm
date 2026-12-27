import { useCallback, useEffect, useRef, useState } from "react";
import { GitBranchBase, GitChangedFilesRef } from "../../bridge/commands";
import { branchCaption, type BranchBase } from "../components/files/useBranchChanges";
import type { MentionItem } from "../mentions";
import { plural } from "../projectArchive";

export function branchRow(base: BranchBase | null, files: number): MentionItem | null {
  if (!base || base.range !== "since" || base.commits === 0 || files === 0) return null;
  return {
    kind: "branch-diff",
    label: "Changes on this branch",
    insert: "branch",
    detail: `${branchCaption(base)}, ${plural(files, "file")}`,
  };
}

// The "@" row for everything the branch's own commits changed, there while it
// has any. Read when the input gains focus and again at each "@".
export function useBranchMention(cwd: string, active: boolean) {
  const [row, setRow] = useState<MentionItem | null>(null);
  const live = useRef("");
  const reading = useRef("");

  const refresh = useCallback(async () => {
    if (!active || !cwd || reading.current === cwd) return;
    reading.current = cwd;
    let next: MentionItem | null = null;
    try {
      const base = (await GitBranchBase(cwd)) as BranchBase | null;
      const files = base?.range === "since" && base.commits > 0 ? await GitChangedFilesRef(cwd, base.rev) : [];
      next = branchRow(base ?? null, Array.isArray(files) ? files.length : 0);
    } catch {
      // Not a repository, or git couldn't say: no row.
    } finally {
      if (reading.current === cwd) reading.current = "";
    }
    if (live.current === cwd) setRow((prev) => (prev?.detail === next?.detail ? prev : next));
  }, [active, cwd]);

  useEffect(() => {
    live.current = active ? cwd : "";
    setRow(null);
    void refresh();
    return () => {
      live.current = "";
    };
  }, [active, cwd, refresh]);

  return { row, refresh };
}
