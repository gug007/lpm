import { useEffect, useRef, useState } from "react";
import { usePageErrorCounts } from "../store/pageErrors";
import { startTabPageOver } from "./tabPages";

/** Starts a page that ran into errors over when its data is asked for anew: its
 *  script may have stopped before it could take any. `round` counts the starts,
 *  as the page's key. */
export function usePageRestart(tabId: string, errorsId: string | null, loading: boolean) {
  const [round, setRound] = useState(0);
  const asked = useRef(false);

  useEffect(() => {
    if (loading || !asked.current) return;
    asked.current = false;
    startTabPageOver(tabId);
    setRound((n) => n + 1);
  }, [loading, tabId]);

  const beforeRefresh = () => {
    asked.current = !!errorsId && !!usePageErrorCounts.getState().counts[errorsId];
  };
  return { round, beforeRefresh };
}
