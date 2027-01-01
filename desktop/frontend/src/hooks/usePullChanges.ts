import { useCallback, useEffect, useRef, useState } from "react";
import { PullRequestChanges } from "../../bridge/commands";
import { pullError, type PullChanges } from "../pulls";
import { followCommits } from "../store/pullReview";
import { useEventListener } from "./useEventListener";

// Coming back to the tab looks for new commits after this long.
const FRESH_MS = 60_000;

const sameCommits = (a: PullChanges | null, b: PullChanges) => a?.base === b.base && a.head === b.head;

/** What a pull request changes, read while its tab is shown. A read that finds
 *  the same commits leaves what's on screen alone. `reads` counts them as they
 *  start, for what is read beside them. */
export function usePullChanges(project: string, root: string, number: number, visible: boolean) {
  const [changes, setChanges] = useState<PullChanges | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [reads, setReads] = useState(0);
  const readAt = useRef(0);
  const reading = useRef(false);

  const reload = useCallback(async () => {
    if (reading.current) return;
    reading.current = true;
    setLoading(true);
    setReads((n) => n + 1);
    try {
      const next = await PullRequestChanges(root, number);
      await followCommits(root, number, next);
      setChanges((prev) => (sameCommits(prev, next) ? prev : next));
      setError("");
      readAt.current = Date.now();
    } catch (err) {
      setError(pullError(project, String(err), "pull_request_changes", "read a pull request's changes"));
    } finally {
      reading.current = false;
      setLoading(false);
    }
  }, [project, root, number]);

  const look = useCallback(() => {
    if (!document.hidden && Date.now() - readAt.current > FRESH_MS) void reload();
  }, [reload]);
  useEffect(() => {
    if (visible) look();
  }, [visible, look]);
  useEventListener("focus", look, window, visible);

  return { changes, error, loading, reads, reload };
}
