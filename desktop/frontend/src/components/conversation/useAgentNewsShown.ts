import { useLayoutEffect } from "react";
import { newsOpened, newsShown, useAgentNews } from "../../store/agentNews";

/**
 * Shows a chat opened from its agent's notification at what's new. One kept in
 * a project out of sight holds what it last read: it's at the end at once, and
 * at the new answer when that is in.
 */
export function useAgentNewsShown(
  terminalId: string,
  active: boolean,
  caughtUp: boolean,
  toEnd: () => void,
  toNewest: () => void,
): void {
  const wanted = useAgentNews((s) => active && newsOpened(s, terminalId));
  useLayoutEffect(() => {
    if (wanted) toEnd();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as the news is opened
  }, [wanted]);
  useLayoutEffect(() => {
    if (!wanted || !caughtUp) return;
    newsShown();
    toNewest();
  }, [wanted, caughtUp, toNewest]);
}
