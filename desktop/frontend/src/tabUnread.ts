import { MarkTabUnread } from "../bridge/commands";
import { agentSessionOf } from "./agentSession";
import type { PaneStatus } from "./hooks/usePaneStatus";
import { detectAICLI } from "./slashCommands";
import type { TerminalInstance } from "./paneTree";

export interface TabAgent {
  provider: string;
  // Empty when the tab doesn't know its conversation.
  sessionId: string;
}

/** The agent a tab ran, when Mark as unread can put a finish back on the tab:
 *  one lpm no longer keeps, archived or dismissed. Null for a tab showing a
 *  status now, or one that never ran an agent. */
export function unreadAgentOf(tab: TerminalInstance, status: PaneStatus | undefined): TabAgent | null {
  if (status && [status.running, status.done, status.waiting, status.error].some((s) => s.has(tab.id))) {
    return null;
  }
  const ref = agentSessionOf(tab);
  if (ref) return { provider: ref.provider, sessionId: ref.sessionId };
  const cli = detectAICLI(tab.startCmd ?? tab.resumeCmd);
  return cli ? { provider: cli, sessionId: "" } : null;
}

export function markTabUnread(project: string, paneId: string, agent: TabAgent): void {
  MarkTabUnread(project, paneId, agent.provider, agent.sessionId).catch(() => {});
}
