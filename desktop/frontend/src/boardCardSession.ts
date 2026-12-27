import { useMemo, useSyncExternalStore } from "react";
import { agentSessionRefOf, isAgentSessionProvider, isValidAgentSessionId, type AgentSessionRef } from "./agentSession";
import { statusKeyPrefix, statusProvider } from "./agentStatus";
import type { BoardCard } from "./boardModel";
import type { SidebarAgentRow } from "./sidebarAgents";
import type { ProjectInfo } from "./types";
import { parseAgentSession } from "./peer/hostTerminals";
import { collectPersistedTabs, getProjectTerminals, subscribeTerminalsChanged } from "./terminals";

/** The conversation a project's saved tab goes on with, by its terminal. */
export function savedTabSession(projectName: string, terminalId: string): AgentSessionRef | null {
  const tabs = collectPersistedTabs(getProjectTerminals(projectName).panes);
  const tab = tabs.find((t) => t.keptId === terminalId || t.id === terminalId);
  return tab && !tab.agentEnded ? agentSessionRefOf(tab.resumeCmd) : null;
}

// Claude and OpenCode report under the conversation they run, or under their tab
// before they have said which it is.
function keySession(key: string, terminalId: string): AgentSessionRef | null {
  const provider = statusProvider(key);
  if (!isAgentSessionProvider(provider) || provider === "codex") return null;
  const sessionId = key.slice(statusKeyPrefix(provider)?.length ?? 0);
  return sessionId !== terminalId && isValidAgentSessionId(sessionId) ? { provider, sessionId } : null;
}

/** The conversation of an agent whose tab this window never opened: as its own
 *  computer said, as the tab was saved, or as its status names it. */
export function unopenedSession({
  project,
  agent,
}: {
  project: Pick<ProjectInfo, "name" | "tabs">;
  agent: Pick<SidebarAgentRow, "key" | "terminalId">;
}): AgentSessionRef | null {
  const { terminalId } = agent;
  if (!terminalId) return null;
  return (
    parseAgentSession(project.tabs?.find((t) => t.id === terminalId)?.session) ??
    savedTabSession(project.name, terminalId) ??
    keySession(agent.key, terminalId)
  );
}

/** `unopenedSession`, kept up with the saved tabs; null once `opened`. */
export function useUnopenedSession(card: BoardCard, opened: boolean): AgentSessionRef | null {
  const found = useSyncExternalStore(subscribeTerminalsChanged, () => {
    const ref = opened ? null : unopenedSession(card);
    return ref && `${ref.provider} ${ref.sessionId}`;
  });
  return useMemo(() => {
    const [provider, sessionId] = found?.split(" ") ?? [];
    return isAgentSessionProvider(provider) ? { provider, sessionId } : null;
  }, [found]);
}
