import { useCallback, useEffect, useRef, useState } from "react";
import { GitChangedFiles } from "../../bridge/commands";
import { useEventListener } from "./useEventListener";
import { useGitChanged } from "./useGitChanged";

/** How many files the Commit window would list. While `paused` it keeps the last
 *  count, and counts again after. */
export function useUncommittedCount(projectPath: string, paused: boolean): number {
  const [count, setCount] = useState(0);
  const asked = useRef(0);

  const read = useCallback(() => {
    const ask = ++asked.current;
    GitChangedFiles(projectPath)
      .then((files) => ask === asked.current && setCount(files?.length ?? 0))
      .catch(() => {});
  }, [projectPath]);

  useEffect(() => {
    if (!paused) read();
  }, [read, paused]);
  useGitChanged(projectPath, read, !paused);
  useEventListener("focus", read, window, !paused);

  return count;
}
