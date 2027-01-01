import { useEffect, useState } from "react";
import { MergeTrial } from "../../bridge/commands";

/** The files a merge of `branch` would conflict in, or that it's being found out.
 *  Null when there's nothing to ask, or no telling. */
export function useMergeTrial(projectPath: string, branch: string | null, tick: number): readonly string[] | "checking" | null {
  const [trial, setTrial] = useState<readonly string[] | "checking" | null>(null);
  useEffect(() => {
    if (!branch) {
      setTrial(null);
      return;
    }
    let live = true;
    setTrial("checking");
    MergeTrial(projectPath, branch).then(
      (files) => live && setTrial(files),
      () => live && setTrial(null),
    );
    return () => {
      live = false;
    };
  }, [projectPath, branch, tick]);
  return trial;
}
