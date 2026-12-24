import { lazy, memo, Suspense, useEffect, useRef, useState } from "react";
import { archiveAgents, finishPaused, markAgentSeen, markAgentUnread } from "../agentArchive";
import { edgeAgentsOfRow } from "../sidebarAgentEdges";
import type { SidebarAgentRow } from "../sidebarAgents";
import { AGENT_BLOCK_ATTR } from "../sidebarAskDock";
import { useExpandedSeenAgents } from "../sidebarCollapsed";
import { isPeerName } from "../peer/markers";
import { canArchive, foldSeenRows } from "../sidebarSeenAgents";
import { DEFAULT_KEEP_FINISHED_AGENTS, DEFAULT_SEEN_SHOWN, useSettingsStore } from "../store/settings";
import { SidebarAgentAsk } from "./SidebarAgentAsk";
import { SidebarAgentFold } from "./SidebarAgentFold";
import { SidebarAgentLine } from "./SidebarAgentLine";
import { SidebarAgentMenu, type AgentTabAction } from "./SidebarAgentMenu";
import { SidebarPeerAgentAsk } from "./SidebarPeerAgentAsk";
import { useAgentRowDrag } from "../hooks/useAgentRowDrag";

// Loaded when first opened: the panel reaches into Settings and paired
// computers, which the sidebar has no other need of.
const SidebarAgentSettings = lazy(() =>
  import("./SidebarAgentSettings").then((m) => ({ default: m.SidebarAgentSettings })),
);

export interface SidebarAgentRowsProps {
  projectName: string;
  /** The project as the sidebar names it, where that is not the name the rest
   *  of the app routes by: a copy's label, or a paired host's project. */
  label?: string;
  agents: SidebarAgentRow[];
  /** Set when the project row above sits inside an expanded folder, so its
   *  tasks take the same disclosure step and stay under its name. */
  indented?: boolean;
  /** Set under a footer nav row, whose icon is wider than a project's dot, so
   *  the names still start where the label above them does. */
  underNav?: boolean;
  /** The terminal on screen right now, or null when this project isn't the one
   *  being looked at. The row that owns it is marked as where the user is. */
  activeTerminalId?: string | null;
  /** Set where these lines can scroll away and nothing else shows the agents. */
  signalsEdge?: boolean;
  onOpenAgent: (projectName: string, agent: SidebarAgentRow) => void;
  /** A right-click menu action on the row's tab, at the point it was asked. */
  onAgentAction?: (
    projectName: string,
    agent: SidebarAgentRow,
    action: AgentTabAction,
    at: { x: number; y: number },
  ) => void;
}

/** What a project has agents on, under its row: one line per task, in the order
 *  their tabs sit in. Each line opens its terminal, and the one already on
 *  screen is marked. Finishes already seen stay until archived; past the number
 *  Settings shows, the older of them fold into one line. */
export const SidebarAgentRows = memo(function SidebarAgentRows({
  projectName,
  label,
  agents,
  indented,
  underNav,
  activeTerminalId,
  signalsEdge,
  onOpenAgent,
  onAgentAction,
}: SidebarAgentRowsProps) {
  const lead = indented ? "pl-[25px]" : underNav ? "pl-3" : "pl-2.5";
  const [menu, setMenu] = useState<{ agent: SidebarAgentRow; x: number; y: number } | null>(null);
  const [settings, setSettings] = useState<{ key: string; anchor: HTMLElement; trigger: HTMLElement | null } | null>(
    null,
  );
  const listRef = useRef<HTMLDivElement>(null);
  const drag = useAgentRowDrag(projectName, agents, listRef);
  const limit = useSettingsStore((s) => s.seenAgentsShown ?? DEFAULT_SEEN_SHOWN);
  const keepsSeen = useSettingsStore((s) => s.keepFinishedAgents ?? DEFAULT_KEEP_FINISHED_AGENTS);
  const expanded = useExpandedSeenAgents((s) => s.collapsed.has(projectName));
  const toggleExpanded = useExpandedSeenAgents((s) => s.toggle);
  const onScreen = activeTerminalId ?? null;
  const { shown, folded } = foldSeenRows(agents, limit, onScreen);
  const visible = expanded ? agents : shown;
  // A paired machine reads its own agents' screens and types their answers.
  const onPeer = isPeerName(projectName);
  // Read from the rows as they are now, so the panel speaks for the row's
  // latest state and goes away with it.
  const settingsAgent = settings ? visible.find((a) => a.key === settings.key) : undefined;
  useEffect(() => {
    if (settings && !settingsAgent) setSettings(null);
  }, [settings, settingsAgent]);

  const lineOf = (agent: SidebarAgentRow) =>
    [...(listRef.current?.querySelectorAll<HTMLElement>("[data-agent-row]") ?? [])].find(
      (el) => el.dataset.agentRow === agent.key,
    );

  // From the row's menu: beside the row, as its own button would open it.
  const openSettings = (agent: SidebarAgentRow) => {
    const anchor = lineOf(agent)?.parentElement;
    if (anchor) setSettings({ key: agent.key, anchor, trigger: anchor.querySelector("[data-agent-settings]") });
  };

  const open = (agent: SidebarAgentRow) => {
    if (agent.seenAt !== undefined) markAgentSeen(projectName, agent);
    onOpenAgent(projectName, agent);
  };

  const archive = (agent: SidebarAgentRow, viaKeyboard: boolean) => {
    const lines = [...(listRef.current?.querySelectorAll<HTMLElement>("[data-agent-row]") ?? [])];
    const at = lines.findIndex((el) => el.dataset.agentRow === agent.key);
    const next = viaKeyboard ? lines[at + 1] ?? lines[at - 1] : undefined;
    archiveAgents(projectName, [agent]);
    next?.focus();
  };
  const pause = menu?.agent.pause;
  // A quiet pinned tab has nothing to archive: its row offers Unpin instead.
  const unpin = (agent: SidebarAgentRow) =>
    onAgentAction && agent.terminalId && agent.quiet
      ? (at: { x: number; y: number }) => onAgentAction(projectName, agent, "pin", at)
      : undefined;

  return (
    <div
      ref={listRef}
      data-agent-rows={projectName}
      className="relative mb-0.5 flex flex-col"
      onPointerDownCapture={drag.onPointerDownCapture}
      onClickCapture={drag.onClickCapture}
    >
      {drag.dropLine !== null && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-2 right-2 z-10 h-0.5 -translate-y-1/2 rounded-full bg-[var(--accent-cyan)]"
          style={{ top: drag.dropLine }}
        />
      )}
      {visible.map((agent) => (
        <div key={agent.key} {...{ [AGENT_BLOCK_ATTR]: agent.key }}>
          <SidebarAgentLine
            agent={agent}
            where={label ?? projectName}
            lead={lead}
            active={agent.terminalId !== null && agent.terminalId === onScreen}
            edgeAgents={signalsEdge ? edgeAgentsOfRow(agent) : undefined}
            onOpen={() => open(agent)}
            onMenu={(at) => setMenu({ agent, ...at })}
            onArchive={canArchive(agent) ? (viaKeyboard) => archive(agent, viaKeyboard) : undefined}
            onUnpin={unpin(agent)}
            onSettings={({ anchor, trigger }) =>
              setSettings((open) => (open?.key === agent.key ? null : { key: agent.key, anchor, trigger }))
            }
            settingsOpen={settingsAgent?.key === agent.key}
          />
          {agent.state === "needs-you" &&
            agent.terminalId &&
            agent.terminalId !== onScreen &&
            (onPeer ? (
              <SidebarPeerAgentAsk
                projectName={projectName}
                terminalId={agent.terminalId}
                since={agent.since}
                lead={lead}
                onOpen={() => open(agent)}
              />
            ) : (
              <SidebarAgentAsk terminalId={agent.terminalId} lead={lead} onOpen={() => open(agent)} />
            ))}
        </div>
      ))}
      {folded.length > 0 && (
        <SidebarAgentFold
          count={folded.length}
          expanded={expanded}
          lead={lead}
          onToggle={() => toggleExpanded(projectName)}
          onArchive={() => archiveAgents(projectName, folded, label ?? projectName)}
        />
      )}
      {menu && (
        <SidebarAgentMenu
          x={menu.x}
          y={menu.y}
          projectName={projectName}
          agent={menu.agent}
          onOpen={() => open(menu.agent)}
          onAction={
            onAgentAction &&
            ((action) => onAgentAction(projectName, menu.agent, action, { x: menu.x, y: menu.y }))
          }
          onArchive={canArchive(menu.agent) ? () => archiveAgents(projectName, [menu.agent]) : undefined}
          onMarkSeen={
            keepsSeen && canArchive(menu.agent) && menu.agent.seenAt === undefined
              ? () => markAgentSeen(projectName, menu.agent)
              : undefined
          }
          onMarkUnread={
            menu.agent.seenAt !== undefined ? () => markAgentUnread(projectName, menu.agent) : undefined
          }
          onFinishPause={pause ? () => finishPaused(projectName, pause) : undefined}
          onSettings={() => openSettings(menu.agent)}
          onClose={() => setMenu(null)}
        />
      )}
      {settings && settingsAgent && (
        <Suspense fallback={null}>
          <SidebarAgentSettings
            projectName={projectName}
            agent={settingsAgent}
            anchor={settings.anchor}
            trigger={settings.trigger}
            onClose={() => setSettings(null)}
          />
        </Suspense>
      )}
    </div>
  );
});
