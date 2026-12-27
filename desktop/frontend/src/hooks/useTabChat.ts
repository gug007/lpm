import { useMemo } from "react";
import { isAgentSessionProvider, type AgentSessionRef } from "../agentSession";
import { unopenedSession } from "../boardCardSession";
import { useAppStore } from "../store/app";
import { useTerminalTargets, type TerminalTargetInfo } from "../store/terminalTargets";
import type { SidebarAgentRow } from "../sidebarAgents";
import type { ProjectInfo } from "../types";

/** The conversation of the agent in a tab, open in this window or not; `session`
 *  is null where lpm can't read it. `target` is the tab, once open. */
export function useTabChat(
  projectName: string,
  agent: Pick<SidebarAgentRow, "key" | "terminalId">,
): { project: ProjectInfo | undefined; target: TerminalTargetInfo | undefined; session: AgentSessionRef | null } {
  const { key, terminalId } = agent;
  const project = useAppStore((s) => s.projects.find((p) => p.name === projectName));
  const target = useTerminalTargets((s) => s.byProject[projectName]?.find((t) => t.id === terminalId));
  const found = target
    ? target.chat
    : unopenedSession({ project: project ?? { name: projectName }, agent: { key, terminalId } });
  // As one string, so a session found again under a new object stays the same one.
  const ref = found && isAgentSessionProvider(found.provider) ? JSON.stringify(found) : null;
  const session = useMemo<AgentSessionRef | null>(() => ref && JSON.parse(ref), [ref]);
  return { project, target, session };
}
