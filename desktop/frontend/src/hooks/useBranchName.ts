import { useCallback, useEffect, useState } from "react";
import { GitStatus } from "../../bridge/commands";
import { useGitChanged } from "./useGitChanged";

export const DETACHED_HEAD = "Detached HEAD";

/** The branch a folder has checked out, as it is said on screen. Empty until read, and where Git can't say. */
export function useBranchName(projectPath: string): string {
  const [name, setName] = useState("");
  const read = useCallback(() => {
    if (!projectPath) return;
    void Promise.resolve(GitStatus(projectPath)).then(
      (status) => setName(status?.isGitRepo ? (status.detached ? DETACHED_HEAD : status.branch) : ""),
      () => {},
    );
  }, [projectPath]);
  useEffect(() => {
    setName("");
    read();
  }, [read]);
  useGitChanged(projectPath, read);
  return name;
}
