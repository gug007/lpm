import { useMemo, useRef } from "react";
import type { SessionRow } from "../../agentSessions";
import type { RecentChats } from "../../components/conversation/conversationScope";
import type { PersistedHistoryEntry } from "../../terminals";

interface RecentChatsDeps {
  /** Each live agent conversation's tab, by session id. */
  liveAgentSessions: () => Map<string, string>;
  focusTerminalById: (id: string) => void;
  resumeFromHistory: (entry: PersistedHistoryEntry) => unknown;
}

// A recent conversation picked from a chat with nothing in it yet: its tab when
// it's open, else resumed in a new one. Read through a ref, so a chat's actions
// stay the same as tabs come and go.
export function useRecentChats(deps: RecentChatsDeps): RecentChats {
  const latest = useRef(deps);
  latest.current = deps;
  return useMemo<RecentChats>(
    () => ({
      tabOf: (sessionId) => latest.current.liveAgentSessions().get(sessionId),
      openCount: () => latest.current.liveAgentSessions().size,
      resume: (row: SessionRow) => {
        const { liveAgentSessions, focusTerminalById, resumeFromHistory } = latest.current;
        const open = row.sessionId ? liveAgentSessions().get(row.sessionId) : undefined;
        if (open) return focusTerminalById(open);
        void resumeFromHistory({
          label: row.label,
          sessionTitle: row.title,
          sessionTitleId: row.sessionTitleId,
          sessionTitleSource: row.sessionTitleSource,
          resumeCmd: row.resumeCmd,
          actionName: row.actionName,
          closedAt: row.updatedAt,
        });
      },
    }),
    [],
  );
}
