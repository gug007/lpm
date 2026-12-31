import { Archive, ArrowUpRight, Circle, CircleCheck, CircleDot, Copy, GitFork, Pencil, Pin, PinOff, Settings2, Square, Users, Volume2 } from "lucide-react";
import { ARCHIVE_AGENT_CHORD } from "../agentArchive";
import { isMovableAgent, movesByMemory } from "../agentMovePlan";
import { moveAgent } from "../agentMoves";
import { FINISH_PAUSED_LABEL, PAUSED_LABEL } from "../agentPause";
import { AGENT_STATE_LABEL } from "../agentStatus";
import { chordLabel } from "../keys";
import { peerSlugOf } from "../peer/markers";
import type { SidebarAgentRow } from "../sidebarAgents";
import { archiveBlocked } from "../sidebarSeenAgents";
import { XIcon } from "./icons";
import { TabContinueOnSubmenu } from "./terminal/TabContinueOnSubmenu";
import { TabMoveToSubmenu } from "./terminal/TabMoveToSubmenu";
import { ContextMenuItem } from "./ui/ContextMenuItem";
import { ContextMenuSeparator } from "./ui/ContextMenuSeparator";
import { ContextMenuShell } from "./ui/ContextMenuShell";

export type AgentTabAction = "rename" | "stop" | "copyAnswer" | "readAnswer" | "fork" | "share" | "pin" | "close";

interface SidebarAgentMenuProps {
  x: number;
  y: number;
  projectName: string;
  agent: SidebarAgentRow;
  onOpen: () => void;
  // Absent where the tab can't take requests; the row then only opens.
  onAction?: (action: AgentTabAction) => void;
  // Absent while the agent is still working or asking, which Archive says why.
  onArchive?: () => void;
  onMarkSeen?: () => void;
  onMarkUnread?: () => void;
  // Whether its turn can be stopped from here.
  canStop?: boolean;
  // Its last answer can be read aloud from here, or is being read.
  read?: "offered" | "reading";
  // Present while the row is paused: says its work is over.
  onFinishPause?: () => void;
  onSettings?: () => void;
  onClose: () => void;
}

// An agent row's right-click menu: its tab's own actions, without opening the
// tab first, and putting the row itself away.
export function SidebarAgentMenu({
  x,
  y,
  projectName,
  agent,
  onOpen,
  onAction,
  onArchive,
  onMarkSeen,
  onMarkUnread,
  canStop,
  read,
  onFinishPause,
  onSettings,
  onClose,
}: SidebarAgentMenuProps) {
  const close = (fn: () => void) => () => {
    fn();
    onClose();
  };
  const act = onAction && agent.terminalId ? (action: AgentTabAction) => close(() => onAction(action)) : null;
  const seen = agent.seenAt !== undefined;

  return (
    <ContextMenuShell x={x} y={y} minWidth={190} onClose={onClose}>
      <div className="px-3 pb-1 pt-1.5 text-[10.5px] text-[var(--text-muted)]">
        {agent.provider} · {agent.pause ? PAUSED_LABEL : AGENT_STATE_LABEL[agent.state]}
        {seen && " · Seen"}
      </div>
      <ContextMenuItem label="Open" icon={<ArrowUpRight size={12} />} onClick={close(onOpen)} />
      {act && <ContextMenuItem label="Rename" icon={<Pencil size={12} />} onClick={act("rename")} />}
      {act && canStop && <ContextMenuItem label="Stop" icon={<Square size={12} />} onClick={act("stop")} />}
      {onFinishPause && (
        <ContextMenuItem
          label={FINISH_PAUSED_LABEL}
          icon={<CircleCheck size={12} />}
          onClick={close(onFinishPause)}
        />
      )}
      {act && (
        <>
          <ContextMenuItem label="Copy last answer" icon={<Copy size={12} />} onClick={act("copyAnswer")} />
          {read && (
            <ContextMenuItem
              label={read === "reading" ? "Stop reading" : "Read last answer"}
              icon={read === "reading" ? <Square size={12} /> : <Volume2 size={12} />}
              onClick={act("readAnswer")}
            />
          )}
          <ContextMenuItem label="Fork session" icon={<GitFork size={12} />} onClick={act("fork")} />
          {!peerSlugOf(projectName) && (
            <ContextMenuItem label="Share tab…" icon={<Users size={12} />} onClick={act("share")} />
          )}
          {agent.terminalId && (
            <TabMoveToSubmenu projectName={projectName} terminalId={agent.terminalId} onClose={onClose} />
          )}
          {agent.terminalId && isMovableAgent(agent.key) && (
            <TabContinueOnSubmenu
              projectName={projectName}
              byMemory={movesByMemory(agent.key)}
              onPick={(target) => void moveAgent(projectName, agent.terminalId!, target.slug)}
              onClose={onClose}
            />
          )}
          {agent.pinned !== undefined && (
            <ContextMenuItem
              label={agent.pinned ? "Unpin tab" : "Pin tab"}
              icon={agent.pinned ? <PinOff size={12} /> : <Pin size={12} />}
              onClick={act("pin")}
            />
          )}
        </>
      )}
      <ContextMenuSeparator />
      {onMarkUnread && (
        <ContextMenuItem label="Mark as unread" icon={<CircleDot size={12} />} onClick={close(onMarkUnread)} />
      )}
      {onMarkSeen && <ContextMenuItem label="Mark as seen" icon={<Circle size={12} />} onClick={close(onMarkSeen)} />}
      <ContextMenuItem
        label="Archive"
        description={onArchive ? undefined : archiveBlocked(agent)}
        icon={<Archive size={12} />}
        shortcut={chordLabel(ARCHIVE_AGENT_CHORD)}
        disabled={!onArchive}
        onClick={close(() => onArchive?.())}
      />
      {onSettings && (
        <ContextMenuItem label="Agent settings…" icon={<Settings2 size={12} />} onClick={close(onSettings)} />
      )}
      {act && (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem label="Close tab" icon={<XIcon />} onClick={act("close")} />
        </>
      )}
    </ContextMenuShell>
  );
}
