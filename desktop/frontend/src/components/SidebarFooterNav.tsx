import { useMemo, useRef, useState } from "react";
import { AGENT_STATE_LABEL, AGENT_STATE_TONE, computeProjectStatus } from "../agentStatus";
import { SETTINGS_CHORD } from "../appMenuKeys";
import { chordLabel } from "../keys";
import { useJobsAmbient } from "../hooks/useJobsAmbient";
import { useFooterKeepAwake } from "../hooks/useFooterKeepAwake";
import { useGalleryNavEntry } from "../hooks/useGalleryNavEntry";
import { useLessonsNavEntry } from "../hooks/useLessonsNavEntry";
import { usePhonePaired } from "../hooks/usePhonePaired";
import { hiddenKeys, useArchivingAgents } from "../agentArchive";
import { useAtPlanLimit } from "../hooks/useAtPlanLimit";
import { useAgentProblems } from "../store/agentProblems";
import { sidebarProjectAlert, withTabFacts } from "../sidebarAgents";
import { sidebarAgentRows } from "../sidebarSeenAgents";
import { useCollapsedAgents } from "../sidebarCollapsed";
import {
  DEFAULT_SIDEBAR_NAV,
  isDefaultSidebarNav,
  menuNavItems,
  withSidebarNav,
  type NavItemId,
} from "../sidebarNav";
import { starOnGithub } from "../githubStarred";
import { Archive, HardDrive, ListChecks } from "lucide-react";
import { openMainView } from "../openMainView";
import { openTodosView, useTodos } from "../store/todos";
import { openCount } from "../todos";
import { useAppStore } from "../store/app";
import { openArchiveView, useArchivedCount } from "../store/projectArchive";
import { useGlobalAgentStatus } from "../store/globalAgentStatus";
import { useSettingsStore } from "../store/settings";
import { useWeeklyRecapStore } from "../store/weeklyRecap";
import { useListeningPorts } from "../store/listeningPorts";
import { projectPortCount } from "./ports/portsModel";
import { openPortsView } from "./ports/portsActions";
import { PORTS_CHORD } from "./ports/usePortsWiring";
import { useTerminalTitles } from "../store/terminalTitles";
import { useTabForks } from "../store/tabForks";
import { useSavedTabTitles } from "../store/savedTabTitles";
import { pastTabNamesFor } from "../pastTabNames";
import type { PeerClient } from "../peer/usePeerState";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import {
  HistoryIcon,
  MessageIcon,
  RecapIcon,
  SettingsIcon,
  SmartphoneIcon,
  StarIcon,
  PortForwardIcon,
  StatsIcon,
  TerminalIcon,
  ZapIcon,
} from "./icons";
import { SidebarAgentSummary } from "./SidebarAgentSummary";
import { SidebarFooterMore } from "./SidebarFooterMore";
import { SidebarNavRowMenu } from "./SidebarNavRowMenu";
import { SidebarNavRow, type SidebarNavEntry } from "./SidebarNavRow";
import { SidebarTalkButton } from "./talk/SidebarTalkButton";
import { CountBadge } from "./ui/CountBadge";
import { Tooltip } from "./ui/Tooltip";

interface SidebarFooterNavProps {
  showTerminals: boolean;
  onTerminals: () => void;
  // Puts one of the global Terminals' tabs on screen, from its agent row.
  onOpenTerminalTab: (terminalId: string) => void;
  showScheduled: boolean;
  onScheduled: () => void;
  showUsage: boolean;
  onUsage: () => void;
  showStats: boolean;
  onStats: () => void;
  showMobile: boolean;
  onMobile: () => void;
  showSettings: boolean;
  onSettings: () => void;
  onFeedback: () => void;
  /** Installs the release a check found, the way the sidebar's update row does. */
  onUpdate: () => void;
  /** Paired computers, whose Keep awake the footer's menu offers too. */
  peers?: PeerClient[];
}

const NO_PEERS: PeerClient[] = [];

const FOOTER_ICON_CLASS =
  "flex h-9 w-9 items-center justify-center rounded-md transition-colors";

interface RowMenu {
  entry: SidebarNavEntry;
  x: number;
  y: number;
}

/** The sidebar's footer navigation. Every row lives either here or in the More
 *  menu, and the user moves it across; only Terminals starts out in the open. */
export function SidebarFooterNav({
  showTerminals,
  onTerminals,
  onOpenTerminalTab,
  showScheduled,
  onScheduled,
  showUsage,
  onUsage,
  showStats,
  onStats,
  showMobile,
  onMobile,
  showSettings,
  onSettings,
  onFeedback,
  onUpdate,
  peers = NO_PEERS,
}: SidebarFooterNavProps) {
  const inSidebar = useSettingsStore((s) => s.sidebarNavInSidebar ?? DEFAULT_SIDEBAR_NAV);
  const githubStarred = useSettingsStore((s) => s.githubStarred === true);
  const update = useSettingsStore((s) => s.update);
  const recapOpen = useWeeklyRecapStore((s) => s.open);
  const archived = useArchivedCount();
  const showArchive = useAppStore((s) => s.view === "archive");
  const showDisk = useAppStore((s) => s.view === "disk");
  const showTodos = useAppStore((s) => s.view === "todos");
  const showPorts = useAppStore((s) => s.view === "ports");
  const projectPorts = useListeningPorts((s) => projectPortCount(s.overview?.ports ?? []));
  const phonePaired = usePhonePaired();
  const todosOpen = useTodos((s) => openCount(s.items));
  const todosToReview = useTodos((s) => s.items.filter((t) => t.status === "review").length);
  const reviewDot = <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-blue)]" />;
  const showRecap = useWeeklyRecapStore((s) => s.show);
  const { running, unread, waiting, paused } = useJobsAmbient();
  const [rowMenu, setRowMenu] = useState<RowMenu | null>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  // The sidebar row's popup; in More, the row opens the same panel beside it.
  const gallery = useGalleryNavEntry();
  const lessons = useLessonsNavEntry();
  const keepAwake = useFooterKeepAwake({ peers, footerRef, inSidebar: inSidebar.includes("awake") });

  // Agents in the global Terminals report under the reserved key, which no
  // project row speaks for — so the Terminals row does, the way a project row
  // speaks for its own: its label wears their state and lists them underneath.
  const terminalEntries = useGlobalAgentStatus((s) => s.entries);
  const terminalSeen = useGlobalAgentStatus((s) => s.seen);
  const terminalScheduled = useGlobalAgentStatus((s) => s.scheduled);
  const archiving = useArchivingAgents((s) => s.hidden);
  const liveTitles = useTerminalTitles((s) => s.byProject[GLOBAL_TERMINALS_KEY]);
  const savedTitles = useSavedTabTitles((s) => s.byProject[GLOBAL_TERMINALS_KEY]);
  const terminalTitles = liveTitles ?? savedTitles;
  const terminalForks = useTabForks((s) => s.byProject[GLOBAL_TERMINALS_KEY]);
  const focusedTerminal = useTerminalTitles(
    (s) => s.focusedByProject[GLOBAL_TERMINALS_KEY] ?? null,
  );
  const collapsedAgents = useCollapsedAgents((s) => s.collapsed);
  const toggleAgents = useCollapsedAgents((s) => s.toggle);
  const atPlanLimit = useAtPlanLimit();
  const problems = useAgentProblems((s) => s.byTerminal);
  const terminalStatus = useMemo(
    () => computeProjectStatus(terminalEntries, atPlanLimit),
    [terminalEntries, atPlanLimit],
  );
  const terminalAgents = useMemo(
    () =>
      withTabFacts(
        sidebarAgentRows(
          { statusEntries: terminalEntries, seenEntries: terminalSeen },
          Date.now(),
          terminalTitles,
          hiddenKeys(archiving, GLOBAL_TERMINALS_KEY),
          liveTitles ? undefined : pastTabNamesFor(GLOBAL_TERMINALS_KEY, terminalEntries, terminalSeen),
        ),
        terminalForks,
        terminalScheduled,
        problems,
      ),
    [terminalEntries, terminalSeen, terminalTitles, terminalForks, terminalScheduled, problems, liveTitles, archiving],
  );
  const terminalAlert = sidebarProjectAlert(terminalAgents);

  const isDefault = isDefaultSidebarNav(inSidebar);
  // Read the layout at click time, not at render time: a write goes through the
  // settings file, so a second move made before this component re-renders would
  // otherwise be computed from — and clobber back to — the pre-move list.
  const move = (id: NavItemId, toSidebar: boolean) => {
    const current =
      useSettingsStore.getState().sidebarNavInSidebar ?? DEFAULT_SIDEBAR_NAV;
    void update({ sidebarNavInSidebar: withSidebarNav(current, id, toSidebar) });
  };
  const reset = () => void update({ sidebarNavInSidebar: undefined });

  const automationsTrailing =
    waiting > 0 ? (
      <span className={`text-[10px] font-medium ${AGENT_STATE_TONE["needs-you"]}`}>
        {AGENT_STATE_LABEL["needs-you"]}
      </span>
    ) : running > 0 ? (
      <span className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--accent-cyan)]">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--accent-cyan)]" />
        Running
      </span>
    ) : paused ? (
      <span className="flex items-center gap-1.5 text-[10px] font-medium text-[var(--text-muted)]">
        Paused
        <CountBadge count={unread} label="unread automations" />
      </span>
    ) : (
      <CountBadge count={unread} label="unread automations" />
    );

  // Rebuilt each render: every field but the label and icon is live state, so
  // there is nothing here a memo could hold on to.
  const todosTrailing =
    todosOpen > 0 ? (
      <span
        className="flex items-center gap-1.5 text-[10px] tabular-nums text-[var(--text-muted)]"
        aria-label={`${todosOpen} open to-dos${todosToReview ? `, ${todosToReview} to review` : ""}`}
      >
        {todosToReview > 0 && reviewDot}
        {todosOpen}
      </span>
    ) : undefined;

  const entries: Record<NavItemId, SidebarNavEntry> = {
    todos: {
      id: "todos",
      label: "To-dos",
      icon: <ListChecks size={14} strokeWidth={2} />,
      active: showTodos,
      onSelect: () => openTodosView(),
      description: "Work you wrote down for later, in every project. Run one with an agent when you're ready.",
      trailing: todosTrailing,
      menuSignal: todosToReview > 0 ? "new" : undefined,
      menuHints: todosToReview > 0 ? [`${todosToReview} to-do${todosToReview === 1 ? "" : "s"} to review`] : [],
    },
    terminals: {
      id: "terminals",
      label: "Terminals",
      icon: <TerminalIcon />,
      active: showTerminals,
      onSelect: onTerminals,
      description:
        "Quick shells for scripts, system commands, and anything not tied to a project.",
      status: terminalStatus,
      trailing: terminalAlert ? <SidebarAgentSummary agent={terminalAlert} /> : undefined,
      agents: {
        projectName: GLOBAL_TERMINALS_KEY,
        rows: terminalAgents,
        expanded: !collapsedAgents.has(GLOBAL_TERMINALS_KEY),
        onToggle: () => toggleAgents(GLOBAL_TERMINALS_KEY),
        // Only while the Terminals are on screen is the focused tab the one
        // being looked at; otherwise it is just where they were left.
        activeTerminalId: showTerminals ? focusedTerminal : null,
        // A status whose tab the backend never named can still only take you
        // to the Terminals.
        onOpen: (agent) =>
          agent.terminalId ? onOpenTerminalTab(agent.terminalId) : onTerminals(),
      },
    },
    lessons,
    gallery,
    awake: keepAwake.entry,
    automations: {
      id: "automations",
      label: "Automations",
      icon: <HistoryIcon />,
      active: showScheduled,
      onSelect: onScheduled,
      trailing: automationsTrailing,
      menuSignal: waiting > 0 ? "needs-you" : unread > 0 ? "new" : running > 0 ? "running" : undefined,
      menuHints: [
        waiting > 0 ? `${waiting} automation${waiting === 1 ? "" : "s"} waiting for your answer` : "",
        running > 0 ? "an automation is running" : "",
        unread > 0 ? `${unread} automation${unread === 1 ? "" : "s"} with new messages` : "",
      ].filter(Boolean),
    },
    archive: {
      id: "archive",
      label: "Archive",
      icon: <Archive size={14} strokeWidth={2} />,
      active: showArchive,
      onSelect: openArchiveView,
      description: "Projects you archived, with the space each takes, and the way to bring one back.",
      trailing:
        archived > 0 ? (
          <span
            className="text-[10px] tabular-nums text-[var(--text-muted)]"
            aria-label={`${archived} archived projects`}
          >
            {archived}
          </span>
        ) : undefined,
    },
    disk: {
      id: "disk",
      label: "Disk space",
      icon: <HardDrive size={14} strokeWidth={2} />,
      active: showDisk,
      onSelect: () => openMainView("disk"),
      description: "Free up space from builds, installed packages, old test runs and caches.",
    },
    usage: {
      id: "usage",
      label: "Usage",
      icon: <ZapIcon />,
      active: showUsage,
      onSelect: onUsage,
    },
    stats: {
      id: "stats",
      label: "Stats",
      icon: <StatsIcon />,
      active: showStats,
      onSelect: onStats,
    },
    ports: {
      id: "ports",
      label: "Ports",
      icon: <PortForwardIcon />,
      active: showPorts,
      onSelect: openPortsView,
      description: `Every listening port, with the project and service that holds it  ·  ${chordLabel(PORTS_CHORD)}`,
      trailing:
        projectPorts > 0 ? (
          <span className="text-[10px] tabular-nums text-[var(--text-muted)]" aria-label={`${projectPorts} ports held by your projects`}>
            {projectPorts}
          </span>
        ) : undefined,
    },
    recap: {
      id: "recap",
      label: "Weekly recap",
      icon: <RecapIcon />,
      active: recapOpen,
      onSelect: () => showRecap("last"),
      description: "Your agents' week as a card to share: hours, prompts, lines and streak.",
    },
    mobile: {
      id: "mobile",
      label: "Mobile app",
      icon: <SmartphoneIcon />,
      active: showMobile,
      onSelect: onMobile,
    },
    github: {
      id: "github",
      label: "Star on GitHub",
      icon: <StarIcon />,
      active: false,
      onSelect: starOnGithub,
      description: "lpm is free and open source. A star helps other developers find it.",
    },
  };

  // A machine that can't be kept awake has no row for it, and someone who
  // starred lpm isn't asked to again. Once a phone is paired, the menu stops
  // offering to pair one; a row the user pinned stays.
  const shown = (id: NavItemId) =>
    (id !== "awake" || keepAwake.offered) && (id !== "github" || !githubStarred);
  const sidebarIds = inSidebar.filter(shown);
  const menuIds = menuNavItems(inSidebar).filter((id) => shown(id) && (id !== "mobile" || !phonePaired));

  return (
    <div ref={footerRef} className="flex flex-col p-2">
      {sidebarIds.map((id) => (
        <SidebarNavRow
          key={id}
          entry={entries[id]}
          menuOpen={rowMenu?.entry.id === id}
          onOpenMenu={(anchor) => setRowMenu({ entry: entries[id], ...anchor })}
        />
      ))}
      <div className="flex items-center gap-1">
        {menuIds.length > 0 && (
          <SidebarFooterMore
            entries={menuIds.map((id) => entries[id])}
            isDefault={isDefault}
            onMove={(id) => move(id, true)}
            onReset={reset}
            onUpdate={onUpdate}
          />
        )}
        {menuIds.includes("awake") && keepAwake.cup(FOOTER_ICON_CLASS)}
        <SidebarTalkButton className={FOOTER_ICON_CLASS} />
        <Tooltip
          content={`Settings  ·  ${chordLabel(SETTINGS_CHORD)}`}
          triggerClassName="inline-flex shrink-0"
        >
          <button
            type="button"
            onClick={onSettings}
            className={`${FOOTER_ICON_CLASS} ${
              showSettings
                ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            }`}
            aria-label="Settings"
            aria-pressed={showSettings}
          >
            <SettingsIcon />
          </button>
        </Tooltip>
        <Tooltip content="Support & Feedback" triggerClassName="inline-flex shrink-0">
          <button
            type="button"
            onClick={onFeedback}
            className={`${FOOTER_ICON_CLASS} text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]`}
            aria-label="Support & Feedback"
          >
            <MessageIcon />
          </button>
        </Tooltip>
      </div>
      {keepAwake.menu}
      {rowMenu && (
        <SidebarNavRowMenu
          x={rowMenu.x}
          y={rowMenu.y}
          label={rowMenu.entry.label}
          inSidebar
          isDefault={isDefault}
          onMove={() => move(rowMenu.entry.id, false)}
          onReset={reset}
          onClose={() => setRowMenu(null)}
        />
      )}
    </div>
  );
}
