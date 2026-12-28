import { useMemo, useState } from "react";
import type { SessionRow } from "../agentSessions";
import { closedSessions } from "../closedSessions";
import type { RecentChats } from "../components/conversation/conversationScope";
import { getProjectTerminals } from "../terminals";
import { useRecentSessions } from "./useRecentSessions";

/** The project's `count` newest conversations that no tab has open, empty until
 *  they are read. Which tabs are open is read once, as this mounts. */
export function useUnopenedSessions(projectName: string, recent: RecentChats, count: number): SessionRow[] {
  const [saved] = useState(() => ({
    history: closedSessions(projectName),
    hidden: new Set(getProjectTerminals(projectName).hiddenSessions ?? []),
    open: recent.openCount(),
  }));
  const rows = useRecentSessions(projectName, saved.history, saved.hidden, count + saved.open, saved.open);
  return useMemo(
    () => (rows ?? []).filter((row) => !row.sessionId || !recent.tabOf(row.sessionId)).slice(0, count),
    [rows, recent, count],
  );
}
