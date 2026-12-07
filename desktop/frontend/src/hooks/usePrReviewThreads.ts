import { useCallback, useEffect, useRef, useState } from "react";
import { PullRequestThreads } from "../../bridge/commands";
import type { ReviewThreads } from "../types";

export interface PrReviewThreadsState {
  /** Null until read, and when the host can't say (no `gh`, an older paired computer). */
  open: ReviewThreads | null;
  reload: () => void;
  /** Takes a resolved thread off at once, then asks again. */
  drop: (id: string) => void;
}

/** The review comments still open on pull request `number`, read while its
 *  card is open. */
export function usePrReviewThreads(projectPath: string, number: number | undefined): PrReviewThreadsState {
  const [open, setOpen] = useState<ReviewThreads | null>(null);
  const asked = useRef(0);

  const reload = useCallback(() => {
    if (number === undefined) return;
    const ask = ++asked.current;
    PullRequestThreads(projectPath, number)
      .then((answer) => ask === asked.current && setOpen(answer))
      .catch(() => ask === asked.current && setOpen(null));
  }, [projectPath, number]);

  useEffect(() => {
    reload();
  }, [reload]);

  const drop = useCallback(
    (id: string) => {
      setOpen((current) => current && { ...current, threads: current.threads.filter((t) => t.id !== id) });
      reload();
    },
    [reload],
  );

  return { open, reload, drop };
}
