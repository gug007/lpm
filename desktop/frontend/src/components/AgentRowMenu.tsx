import { statusProvider } from "../agentStatus";
import { archiveAgents, finishPaused, markAgentSeen, markAgentUnread } from "../agentArchive";
import type { SidebarAgentRow } from "../sidebarAgents";
import { canArchive } from "../sidebarSeenAgents";
import { DEFAULT_KEEP_FINISHED_AGENTS, useSettingsStore } from "../store/settings";
import { useIsReading } from "../tts/readingTab";
import { SidebarAgentMenu, type AgentTabAction } from "./SidebarAgentMenu";

interface AgentRowMenuProps {
  x: number;
  y: number;
  projectName: string;
  agent: SidebarAgentRow;
  onOpen: () => void;
  onAction?: (action: AgentTabAction) => void;
  onSettings: () => void;
  onClose: () => void;
}

// Claude Code's and Codex's chats are the ones lpm can take an answer from.
const answersReadable = (agent: SidebarAgentRow) =>
  agent.quiet !== "closed" && ["claude", "codex"].includes(statusProvider(agent.key));

/** An agent's right-click menu, on its sidebar row and its board card: what can
 *  be done with its tab, and putting the agent itself away. */
export function AgentRowMenu({ projectName, agent, ...menu }: AgentRowMenuProps) {
  const keepsSeen = useSettingsStore((s) => s.keepFinishedAgents ?? DEFAULT_KEEP_FINISHED_AGENTS);
  const canRead = useSettingsStore((s) => Boolean(s.ttsEnabled));
  const reading = useIsReading(agent.terminalId);
  const { pause } = agent;
  const working = agent.state === "working" && !pause;
  const seen = agent.seenAt !== undefined;
  return (
    <SidebarAgentMenu
      {...menu}
      projectName={projectName}
      agent={agent}
      onArchive={canArchive(agent) ? () => archiveAgents(projectName, [agent]) : undefined}
      onMarkSeen={keepsSeen && canArchive(agent) && !seen ? () => markAgentSeen(projectName, agent) : undefined}
      onMarkUnread={seen ? () => markAgentUnread(projectName, agent) : undefined}
      canStop={working}
      read={reading ? "reading" : canRead && !working && answersReadable(agent) ? "offered" : undefined}
      onFinishPause={pause ? () => finishPaused(projectName, pause) : undefined}
    />
  );
}
