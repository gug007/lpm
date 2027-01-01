import { CommandsTab } from "./commands/CommandsTab";
import { ProjectTodosTab } from "./todos/ProjectTodosTab";
import { NotesView } from "./NotesView";
import { ProjectPullsTab } from "./pulls/ProjectPullsTab";
import { PullChangesTab } from "./pulls/PullChangesTab";
import { reviewsWaiting } from "../pulls";
import { usePulls } from "../store/pulls";
import { CountBadge } from "./ui/CountBadge";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ITheme } from "@xterm/xterm";
import type { AgentSessionSummary } from "../agentSessions";
import { type InteractivePaneHandle } from "./InteractivePane";
import { InteractiveTab } from "./InteractiveTab";
import { BrowserPane } from "./BrowserPane";
import { BrowserMirrorPlaceholder } from "./BrowserMirrorPlaceholder";
import { IS_MIRROR_WINDOW } from "../mirror";
import { MINI_VIEWS_HERE, isMiniViewKept, toggleMiniView } from "../miniViewToggle";
import { detectAICLI } from "../slashCommands";
import { MemoryView } from "./MemoryView";
import { ToolkitView } from "./toolkit/ToolkitView";
import { FilesPane } from "./files/FilesPane";
import { ScheduledView } from "./ScheduledView";
import { SUBPAGE_COLUMN } from "./project-detail/ProjectSubpage";
import { ScrollFadeEdges } from "./ui/ScrollFadeEdges";
import { Pane, type PaneHandle } from "./Pane";
import { TabErrorBoundary } from "./terminal/TabErrorBoundary";
import { HeaderTab } from "./terminal/HeaderTab";
import { PinnedTabs } from "./terminal/PinnedTabs";
import { StripDivider } from "./terminal/StripDivider";
import { TabIcon } from "./terminal/TabIcon";
import { UnsentTabMark } from "./terminal/UnsentTabMark";
import { RenameModal } from "./RenameModal";
import { TabContextMenu } from "./terminal/TabContextMenu";
import { TabClaudeAccountRow } from "./terminal/TabClaudeAccountRow";
import { TabCodexAccountRow } from "./terminal/TabCodexAccountRow";
import { tabPopup } from "../popup/tabPopup";
import { AppTabView } from "../popup/AppTabView";
import { findActionByPath } from "../actionTree";
import { TabClaudeAccountSubmenu } from "./terminal/TabClaudeAccountSubmenu";
import { TabContinueOnSubmenu } from "./terminal/TabContinueOnSubmenu";
import { TabContinueInSubmenu } from "./terminal/TabContinueInSubmenu";
import { TabMoveToSubmenu } from "./terminal/TabMoveToSubmenu";
import { TabOpenOnPhoneMenu } from "./terminal/TabOpenOnPhoneMenu";
import { ClaudeSwitchOverlay } from "./terminal/ClaudeSwitchOverlay";
import { TabViewSubmenu } from "./terminal/TabViewSubmenu";
import { TellWhenItem } from "./terminal/TellWhenItem";
import { TabConversation } from "./conversation/TabConversation";
import type { RecentChats } from "./conversation/conversationScope";
import { ConversationViewToggle } from "./conversation/ConversationViewToggle";
import { conversationSessionOf, useAgentTabView } from "../conversation/agentTabView";
import type { ForkMark } from "../conversation/forkMarks";
import { useClaudeSwitches } from "../store/claudeSwitches";
import { useTabForks } from "../store/tabForks";
import { isClaudeTab, isCodexTab } from "../claudeTab";
import { useHasClaudeAccounts } from "../hooks/useHasClaudeAccounts";
import { ServiceTabContextMenu } from "./terminal/ServiceTabContextMenu";
import { ServiceExitBar } from "./terminal/ServiceExitBar";
import { ServiceCommand } from "./terminal/ServiceCommand";
import { LimitStopBar } from "./terminal/LimitStopBar";
import { TerminalEndedBar } from "./terminal/TerminalEndedBar";
import { TerminalStorageFull } from "./terminal/TerminalStorageFull";
import { useEndedTerminals } from "../store/endedTerminals";
import { IconBtn } from "./terminal/IconBtn";
import {
  ExpandIcon,
  ShrinkIcon,
} from "./terminal/icons";
import { AddTerminalButton } from "./terminal/AddTerminalButton";
import type { RemoteAgentLaunch } from "../remoteAgentTabs";
import { handoffSessionOf, type HandoffTarget } from "../sessionHandoff";
import { handoffSourceOf, otherAgents } from "../agentHandoff";
import type { LaunchpadProject } from "../hooks/useLaunchpad";
import type { RunActionOpts } from "../hooks/useProjectActions";
import type { ActionInfo, AICLI } from "../types";
import { usePaneToolbar } from "../hooks/usePaneToolbar";
import { UndoTurnPicker } from "../undoTurn/UndoTurnPicker";
import type { PaneActionId } from "../paneActions";
import { utilityKindOf, type UtilityTabKind } from "./terminal/utilityTabToggle";
import { TerminalSearchBar, type FindRequest } from "./terminal/TerminalSearchBar";
import type { FindDirection, FindOptions, FindOutcome, FindResults } from "./terminal/terminalFind";
import { XIcon, ZapIcon } from "./icons";
import { Columns2 } from "lucide-react";
import { Tooltip } from "./ui/Tooltip";
import { SortableTab, TabStrip } from "./TerminalTabDnd";
import { PaneEdgeDropZones } from "./PaneEdgeDropZones";
import { canSplitOffTab, type PaneEdge } from "../paneMoves";
import { TerminalComposer } from "./TerminalComposer";
import type { DuplicatePromptSeed, RunPromptHere } from "./BulkDuplicateDialog";
import { useScrollFade } from "../hooks/useScrollFade";
import { useSshRoot } from "../hooks/useSshRoot";
import { useWheelScrollX } from "../hooks/useWheelScrollX";
import { useHeldWidth } from "../hooks/useHeldWidth";
import { openPageOutside } from "../peer/projectPorts";
import type { PageOpeners } from "./terminal/terminalLinks";
import { useFoldedHeader } from "../hooks/useFoldedHeader";
import { foldingButtons, PaneHeaderActions } from "./terminal/PaneHeaderActions";
import { HELD_TABS_ATTR } from "../hooks/useHiddenTabs";
import { pinnedCount } from "../pinnedTabs";
import { computeScrollIntoViewLeft } from "../hooks/scrollIntoViewX";
import { useTabScroll } from "../store/tabScroll";
import {
  ALL_SERVICES,
  followsAgentTitle,
  isTerminalTab,
  tabNameToEdit,
  terminalDisplayLabel,
  filesTabLabel,
  otherClosableTabs,
  type CloseReach,
  terminalOriginLabel,
  type PaneLeaf,
  type PullTabSeed,
  type SplitDirection,
  type TerminalInstance,
} from "../paneTree";
import { agentSessionOf } from "../agentSession";
import { TerminalCopyAnswerOverlay } from "./TerminalCopyAnswerOverlay";
import { useClearStatusOnInteraction } from "../hooks/useClearStatusOnInteraction";
import { useUnreadHold } from "../hooks/useUnreadHold";
import { finishPaused, markAgentUnread } from "../agentArchive";
import { markTabUnread, unreadAgentOf } from "../tabUnread";
import { paneAgentStatus, type PaneStatus } from "../hooks/usePaneStatus";
import { closePaneTooltip, runningAgentCount } from "../paneCloseSummary";
import { webServices } from "../browserServices";
import { useFilesView } from "../store/filesView";
import { canForkSession, forkedFromOf } from "../forkSession";
import { CloseWhenDoneMark } from "./CloseWhenDoneMark";
import { SendLaterTabMark } from "./SendLaterTabMark";
import { ReadingTabIcon } from "./ReadingTabIcon";
import { ReadingTabProgress } from "./ReadingTabProgress";
import { SkillsUnsavedMark } from "./commands/SkillsUnsavedMark";
import { SharedTabMark } from "./share/SharedTabMark";
import { useTabShares } from "../store/tabShares";
import { followTabSound } from "../store/tabSound";
import { chordLabel } from "../keys";
import { isMac } from "../platform";
import { useIsFullscreen } from "../hooks/useIsFullscreen";
import { paneHeaderPadding } from "./terminal/paneHeaderPadding";
import { composerAgentName } from "../composerText";
import { heldFromShell, type AgentTarget } from "../agentAway";
import { heldFromPanel } from "../conversation/heldFromPanel";
import { TabOverflowChip } from "./terminal/TabOverflowChip";
import {
  ALL_STRIP_KEY,
  STRIP_EDGE_ZONE,
  serviceStripKey,
  terminalStripKey,
  usePaneStripOverflow,
} from "./terminal/usePaneStripOverflow";
import { ServiceColumnActions } from "./terminal/ServiceColumnActions";
import { ServiceStateDot } from "./terminal/ServiceStateDot";
import { ServiceTabState } from "./terminal/ServiceTabState";
import { ServiceReadyBadge } from "./terminal/ServiceReadyBadge";
import type { ServiceReadyState } from "../serviceReadyState";
import type { ServiceRestartState } from "../serviceRestart";
import type { SavedLayoutNode } from "../savedLayouts";
import { ServiceLogFilterBar } from "./terminal/ServiceLogFilterBar";
import { useServiceLogs } from "../store/serviceLogs";
import { useShallow } from "zustand/react/shallow";
import { pickCommands, useTerminalCommands } from "../store/terminalCommands";
import { tabCommandDetails, tabCommandMark, terminalStripLabel } from "../tabCommand";
import { CommandMarkIcon } from "./terminal/CommandMarkIcon";
import { copyLink, tabLink } from "../openLinks";
import type { AgentTab } from "../agentMentions";
import type { UseTerminalsResult } from "../hooks/terminals/types";

export type StatusKind = "Done" | "Waiting" | "Error";

/** A running service that the primary pane renders as an additional tab. */
export interface ServiceTabInfo extends ServiceReadyState, ServiceRestartState {
  name: string;
  output: string;
  sessionKey: string;
  cwd: string;
  // Live TCP-listen ports the service's process tree owns, shown on its tab.
  // Empty until the service binds (or always, for remote projects).
  ports?: number[];
  // The port the config names, when the service listens elsewhere instead.
  configuredPort?: number;
  // The service's command has ended; its tab stays with the last output.
  exited?: boolean;
  exitCode?: number | null;
  // The command the service runs, shown on its pane's bar.
  cmd?: string;
}

export interface PaneViewProps {
  pane: PaneLeaf;
  projectName: string;
  projectLabel: string;
  visible: boolean;
  focused: boolean;
  fullscreen: boolean;
  searchActive: boolean;
  searchRequest: FindRequest;
  canClose: boolean;
  fontSize: number;
  composerOpen: boolean;
  themeOverride: ITheme | null;
  paneStatus?: PaneStatus;
  services?: ServiceTabInfo[];
  // Every terminal tab in the whole project, forwarded to the composer's "@"
  // mention so it can reference any terminal's logs or agent.
  allTerminals: AgentTab[];
  // Absolute working directory used to resolve relative paths printed in
  // interactive shells (typically the project root).
  interactiveCwd: string;
  onFocusPane: (paneId: string) => void;
  onFocusTab: (paneId: string, tabIdx: number) => void;
  onFocusService: (paneId: string, serviceName: string) => void;
  onStopService: (serviceName: string) => void;
  onRestartService: (serviceName: string) => void;
  // Absent where services can't be edited from here.
  onEditService?: (serviceName: string) => void;
  onAddTerminal: (paneId: string, shell?: string) => void;
  // The project the + popup starts things in.
  newTabProject: LaunchpadProject;
  // An agent picked from the + popup, opened in this pane.
  onLaunchAgent: (paneId: string, launch: RemoteAgentLaunch) => void;
  // A command typed into the + popup, run in a new terminal in this pane.
  onRunCommand: (paneId: string, command: string, shell?: string) => void;
  // A project action started from the + popup, in this pane.
  onRunAction: (paneId: string, action: ActionInfo, opts?: RunActionOpts) => void;
  // The pane ⌘T asked to show its + popup, until it has.
  newTabPaneId: string | null;
  onNewTabHandled: () => void;
  onAddBrowser: (paneId: string) => void;
  // Shows a page beside what printed its address. Absent where lpm shows none.
  onOpenPage?: (url: string, paneId: string) => void;
  onReviewChanges: (paneId: string) => void;
  onAddToolkit: (paneId: string) => void;
  onAddFiles: (paneId: string) => void;
  // Absent outside a local project, which takes the action off the header.
  onAddAutomations?: (paneId: string) => void;
  onAddCommands: (paneId: string) => void;
  onAddTodos: (paneId: string) => void;
  // Both absent outside a project.
  onAddNotes?: (paneId: string) => void;
  onAddPulls?: (paneId: string) => void;
  // Shows one pull request's changes in a tab of their own.
  onReadPull: (pull: PullTabSeed, paneId: string) => void;
  onResumeSession?: () => void;
  // Opens another of the project's conversations, found by a search across them.
  onOpenChat?: (session: AgentSessionSummary, query: string, item?: string) => void;
  // Where a tab's chat and its forks part, from the project's other tabs.
  forkMarksOf?: (tab: TerminalInstance) => ForkMark[];
  // The project's past conversations. Where they can't be read, closed tabs still list.
  recentChats: RecentChats;
  onCloseTerminal: (paneId: string, tabIdx: number) => void;
  onCloseOtherTerminals: (paneId: string, tabIdx: number, reach?: CloseReach) => void;
  onKeepOpen: (termId: string) => void;
  onRestartTerminal: (terminalId: string) => void;
  onForkTerminal: UseTerminalsResult["forkTerminal"];
  // Fork the tab's agent session into a fresh duplicate of the project.
  // Disabled (false) for peer-hosted and SSH-remote projects, whose sessions
  // this Mac can't duplicate.
  canForkIntoCopy: boolean;
  onForkTerminalIntoCopy: (paneId: string, termId: string, label: string, at?: string) => void;
  // Moves a Claude tab to another Claude account of the machine the project is
  // on. Absent for SSH projects, whose agents use the server's own login.
  onSwitchClaudeAccount?: (terminalId: string, account: string, accountLabel: string) => void;
  // Continues a Claude tab's session on another computer. Absent for SSH projects.
  onContinueSessionOn?: (terminalId: string, target: HandoffTarget) => void;
  // Continues a tab's conversation in another agent, through
  // session memory. Absent for SSH projects, whose transcripts are out of reach.
  onContinueInAgent?: (terminalId: string, agent: AICLI) => void;
  onRenameTerminal: (
    paneId: string,
    tabIdx: number,
    label: string,
    emoji?: string,
  ) => void;
  onRestoreSessionTitle: (paneId: string, tabIdx: number) => void;
  onTogglePinTab: (paneId: string, tabIdx: number) => void;
  onSplit: (paneId: string, direction: SplitDirection) => void;
  // A tab dropped on a pane's edge, or sent from its menu, into a new pane there.
  onMoveToNewPane: (fromPaneId: string, termId: string, targetPaneId: string, edge: PaneEdge) => void;
  // Saved arrangements of panes: the ones on screen as a layout, and opening one.
  layouts: {
    capture: () => SavedLayoutNode | null;
    open: (root: SavedLayoutNode) => void;
    /** The running services, whose logs a starter layout can show. */
    services: string[];
  };
  onClosePane: (paneId: string) => void;
  onToggleUtility: (paneId: string, kind: UtilityTabKind) => void;
  onToggleFullscreen: (paneId: string) => void;
  onRegisterTerminalHandle: (
    terminalId: string,
    handle: InteractivePaneHandle | null,
  ) => void;
  onRegisterServiceHandle: (
    serviceName: string,
    handle: PaneHandle | null,
  ) => void;
  onClearStatus: (terminalId: string, kind: StatusKind) => void;
  onSubmitInput: (terminalId: string, input: string | string[], now?: boolean) => boolean;
  onFocusTerminalInput: (terminalId: string) => void;
  // Open the seeded Duplicate dialog from a composer's split button, carrying
  // the current prompt. On confirm the current project runs it as copy #1
  // (`runHere`) alongside the seed's fresh copies, all in parallel.
  onRunInDuplicates: (seed: DuplicatePromptSeed, runHere: RunPromptHere) => void;
  // Composer memory list → Memory tab: open the tab (or focus the existing one)
  // on the session the user asked to read.
  onOpenMemorySession: (sessionId: string) => void;
  onDetachMemory: (terminalId: string) => void;
  memoryTarget: { name: string; seq: number } | null;
  // Whether the project's agent transcripts can be read: on this Mac, or on the
  // paired machine the project is on. False for SSH-remote projects — hides the
  // terminal's copy-last-answer overlay.
  agentSessionsReadable: boolean;
  onFindInPane: (
    paneId: string,
    query: string,
    direction: FindDirection,
    options: FindOptions,
  ) => FindOutcome;
  onWatchFindInPane: (paneId: string, onResults: (results: FindResults) => void) => () => void;
  filterMode: boolean;
  matchCount: number;
  onFilterInPane: (paneId: string, query: string | null) => void;
  onToggleFilterMode: () => void;
  onCloseSearch: () => void;
}

function PaneViewImpl(props: PaneViewProps) {
  const {
    pane,
    projectName,
    projectLabel,
    visible,
    focused,
    fullscreen,
    searchActive,
    searchRequest,
    canClose,
    fontSize,
    composerOpen,
    themeOverride,
    paneStatus,
    services = [],
    allTerminals,
    interactiveCwd,
    onFocusPane,
    onFocusTab,
    onFocusService,
    onStopService,
    onRestartService,
    onEditService,
    onAddTerminal,
    newTabProject,
    onLaunchAgent,
    onRunCommand,
    onRunAction,
    newTabPaneId,
    onNewTabHandled,
    onAddBrowser,
    onOpenPage,
    onReviewChanges,
    onAddToolkit,
    onAddFiles,
    onAddAutomations,
    onAddCommands,
    onAddTodos,
    onAddNotes,
    onAddPulls,
    onReadPull,
    onResumeSession,
    onOpenChat,
    forkMarksOf,
    recentChats,
    onCloseTerminal,
    onCloseOtherTerminals,
    onKeepOpen,
    onRestartTerminal,
    onForkTerminal,
    canForkIntoCopy,
    onForkTerminalIntoCopy,
    onSwitchClaudeAccount,
    onContinueSessionOn,
    onContinueInAgent,
    onRenameTerminal,
    onRestoreSessionTitle,
    onTogglePinTab,
    onSplit,
    onMoveToNewPane,
    layouts,
    onClosePane,
    onToggleUtility,
    onToggleFullscreen,
    onRegisterTerminalHandle,
    onRegisterServiceHandle,
    onClearStatus,
    onSubmitInput,
    onFocusTerminalInput,
    onRunInDuplicates,
    onOpenMemorySession,
    onDetachMemory,
    memoryTarget,
    agentSessionsReadable,
    onFindInPane,
    onWatchFindInPane,
    filterMode,
    matchCount,
    onFilterInPane,
    onToggleFilterMode,
    onCloseSearch,
  } = props;
  const sshRoot = useSshRoot(projectName);

  const [tabMenu, setTabMenu] = useState<{
    paneId: string;
    tabIdx: number;
    x: number;
    y: number;
  } | null>(null);
  const [serviceMenu, setServiceMenu] = useState<{
    name: string;
    x: number;
    y: number;
  } | null>(null);
  const [renamingTabIdx, setRenamingTabIdx] = useState<number | null>(null);
  const [undoTurns, setUndoTurns] = useState<string | null>(null);
  const switchAccount = useHasClaudeAccounts(projectName) ? onSwitchClaudeAccount : undefined;
  const claudeSwitches = useClaudeSwitches((s) => s.switches);
  const forks = useTabForks((s) => s.byProject[projectName]);

  const hasMultipleServices = services.length > 1;
  const splitOff = canSplitOffTab(pane);
  const browserServices = useMemo(() => webServices(services), [services]);
  const isAllActive =
    pane.activeServiceName === ALL_SERVICES && hasMultipleServices;
  const namedServiceName =
    pane.activeServiceName &&
    services.some((s) => s.name === pane.activeServiceName)
      ? pane.activeServiceName
      : null;
  const activeServiceName: string | null = isAllActive
    ? ALL_SERVICES
    : namedServiceName;
  const terminalIdx =
    pane.tabs.length === 0
      ? -1
      : Math.min(pane.activeTabIdx, pane.tabs.length - 1);
  const activeTerm = terminalIdx >= 0 ? pane.tabs[terminalIdx] : null;
  const activeUtilityTab = activeServiceName === null ? utilityKindOf(activeTerm) : null;
  // Memory and Automations are pages, not a terminal: none of the
  // terminal's tools in their header.
  const pagePanel =
    activeUtilityTab === "memory" ||
    activeUtilityTab === "automations" ||
    activeUtilityTab === "todos" ||
    activeUtilityTab === "notes" ||
    (activeServiceName === null && activeTerm?.kind === "app");
  const pages = useMemo(
    (): PageOpeners => ({
      inLpm: onOpenPage && ((url) => onOpenPage(url, pane.id)),
      outside: (url) => void openPageOutside(projectName, url),
    }),
    [onOpenPage, pane.id, projectName],
  );
  // From the menu an action opens its tab; from a toolbar button it toggles,
  // so the button both shows and dismisses the tab.
  const runPaneAction = useCallback(
    (id: PaneActionId, fromToolbar: boolean) => {
      switch (id) {
        case "review":
          return onReviewChanges(pane.id);
        case "files":
          return fromToolbar ? onToggleUtility(pane.id, "files") : onAddFiles(pane.id);
        case "toolkit":
          return fromToolbar ? onToggleUtility(pane.id, "toolkit") : onAddToolkit(pane.id);
        case "automations":
          return fromToolbar ? onToggleUtility(pane.id, "automations") : onAddAutomations?.(pane.id);
        case "commands":
          return fromToolbar ? onToggleUtility(pane.id, "commands") : onAddCommands(pane.id);
        case "todos":
          return fromToolbar ? onToggleUtility(pane.id, "todos") : onAddTodos(pane.id);
        case "notes":
          return fromToolbar ? onToggleUtility(pane.id, "notes") : onAddNotes?.(pane.id);
        case "pulls":
          return fromToolbar ? onToggleUtility(pane.id, "pulls") : onAddPulls?.(pane.id);
        case "browser":
          return onAddBrowser(pane.id);
        case "resume":
          return onResumeSession?.();
        case "undoTurn":
          return activeTerm && setUndoTurns(activeTerm.id);
      }
    },
    [pane.id, activeTerm, onToggleUtility, onReviewChanges, onAddFiles, onAddToolkit, onAddAutomations, onAddCommands, onAddTodos, onAddNotes, onAddPulls, onAddBrowser, onResumeSession],
  );
  const composerTab =
    activeServiceName === null && activeTerm && isTerminalTab(activeTerm)
      ? activeTerm
      : null;
  const composerStatus = paneAgentStatus(paneStatus, composerTab?.id);
  const composerAgent = composerTab
    ? composerAgentName(
        composerTab.startCmd ?? composerTab.resumeCmd,
        paneStatus?.providers.get(composerTab.id),
      )
    : null;
  // A status report or a conversation title both mean the agent has taken a
  // prompt; the title outlasts a Done the user has already cleared.
  const composerStarted = composerStatus !== null || !!composerTab?.sessionTitle;
  const composerEnded = useEndedTerminals((s) =>
    composerTab && composerTab.id in s.ended ? s.ended[composerTab.id] : undefined,
  );
  const composerForkable = composerTab !== null && canForkSession(composerTab.resumeCmd);
  // The agent conversation behind the active terminal, when its transcript is
  // readable: a connected computer's terminal too, since the project's marked
  // name sends each read to the machine both are on.
  const composerSession = conversationSessionOf(composerTab, projectName, agentSessionsReadable);
  const showsConversation = useAgentTabView() === "conversation" && composerSession !== null;
  const pullsToReview = usePulls((s) => reviewsWaiting(s.projects[projectName]?.list));
  const paneActions = usePaneToolbar({
    pulls: !!onAddPulls,
    notes: !!onAddNotes,
    resume: !!onResumeSession,
    automations: !!onAddAutomations,
    undoTurn: composerAgent !== null && !showsConversation,
  });
  // Where a prompt for the tab's agent goes. Over the chat every prompt is for
  // the agent; in the terminal, only until the agent is quit, after which the
  // input types into the shell as asked.
  const composerAgentTarget: AgentTarget | null =
    composerTab && composerAgent && (showsConversation || !composerTab.agentEnded)
      ? {
          projectName,
          terminalId: composerTab.id,
          agent: composerAgent,
          launchCmd: composerTab.resumeCmd ?? composerTab.startCmd,
          startCmd: composerTab.startCmd,
        }
      : null;

  // A finish that lands on the tab already in front is the easiest one to miss:
  // it arrives while the user is somewhere else entirely. So the badge stays put
  // on the active tab and is retired by the first deliberate input instead of by
  // the tab merely being selected.
  const inFront = visible && focused && activeServiceName === null && activeTerm ? activeTerm.id : null;
  const unreadHold = useUnreadHold(inFront);
  const attentionKinds: StatusKind[] = [];
  if (activeTerm && inFront === activeTerm.id && unreadHold.held !== activeTerm.id) {
    if (paneStatus?.done.has(activeTerm.id)) attentionKinds.push("Done");
    if (paneStatus?.error.has(activeTerm.id)) attentionKinds.push("Error");
  }
  useClearStatusOnInteraction(
    activeTerm?.id ?? null,
    attentionKinds,
    onClearStatus,
  );

  const tabIds = useMemo(() => pane.tabs.map((t) => t.id), [pane.tabs]);
  const tabCommands = useTerminalCommands(useShallow((s) => pickCommands(s.byId, tabIds)));
  const filesViews = useFilesView((s) => s.views);

  const { ref: scrollRef, canScrollLeft, canScrollRight } = useScrollFade<HTMLDivElement>([
    pane.tabs,
    services,
    activeServiceName,
  ]);
  useWheelScrollX(scrollRef);
  const pinned = pinnedCount(pane.tabs);
  const pinnedRef = useRef<HTMLDivElement>(null);
  const heldWidth = useHeldWidth(scrollRef, pinnedRef, [pinned > 0]);
  const tabsRef = useRef<HTMLDivElement>(null);
  const folded = useFoldedHeader(tabsRef, scrollRef, pagePanel ? 0 : foldingButtons(paneActions.toolbar));
  const quiet = canClose && !focused;

  // Keep the focused tab on screen. The margin clears the overflow chip and
  // its fade at each edge so the tab isn't left half-hidden under them.
  const scrollTabIntoView = useCallback(
    (tab: HTMLElement | null, behavior: ScrollBehavior = "smooth") => {
      const container = scrollRef.current;
      if (!container || !tab || tab.closest(`[${HELD_TABS_ATTR}]`)) return;
      const containerRect = container.getBoundingClientRect();
      const tabRect = tab.getBoundingClientRect();
      const next = computeScrollIntoViewLeft({
        scrollLeft: container.scrollLeft,
        clientWidth: container.clientWidth,
        elementLeft: tabRect.left - containerRect.left + container.scrollLeft,
        elementWidth: tabRect.width,
        margin: STRIP_EDGE_ZONE + 12,
        held: heldWidth,
      });
      if (next !== null) container.scrollTo({ left: next, behavior });
    },
    [scrollRef, heldWidth],
  );

  const activateTab = (i: number) => {
    const id = pane.tabs[i].id;
    if (paneStatus?.done.has(id)) onClearStatus(id, "Done");
    if (paneStatus?.error.has(id)) onClearStatus(id, "Error");
    onFocusTab(pane.id, i);
  };
  const stripOverflow = usePaneStripOverflow({
    scrollRef,
    edges: { left: canScrollLeft, right: canScrollRight },
    services,
    tabs: pane.tabs,
    paneStatus,
    filesViews,
    tabIcon: (t) => <TabIcon tab={t} />,
    onSelectService: (name) => onFocusService(pane.id, name),
    onSelectTab: activateTab,
    scrollIntoView: scrollTabIntoView,
    held: heldWidth,
    deps: [pane.tabs, services, activeServiceName],
  });

  // Covers activation that changes state (reuse landing on a different tab,
  // keyboard switches) and explicit reuse requests for the already-active tab
  // (scrollNonce), which change no pane state. Clicks scroll imperatively
  // below, since re-clicking the active tab also wouldn't re-run this effect.
  const scrollNonce = useTabScroll((s) => s.nonce[pane.id] ?? 0);
  useEffect(() => {
    scrollTabIntoView(
      scrollRef.current?.querySelector<HTMLElement>("[data-active-tab]") ?? null,
    );
  }, [scrollTabIntoView, terminalIdx, activeServiceName, pane.tabs.length, scrollNonce]);

  // A strip that gets narrower (window resize, sidebar, a split, a hidden
  // project shown again) would otherwise leave the active tab off the edge.
  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() =>
      scrollTabIntoView(container.querySelector<HTMLElement>("[data-active-tab]"), "instant"),
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, [scrollRef, scrollTabIntoView]);

  const renderTab = (t: TerminalInstance, i: number) => {
    const isActive = activeServiceName === null && i === terminalIdx;
    const isDone = paneStatus?.done.has(t.id) ?? false;
    // Waiting persists across tab clicks, unlike Done and Error: the
    // dialog is still open, and answering it is what ends the wait.
    const isWaiting = paneStatus?.waiting.has(t.id) ?? false;
    const isError = paneStatus?.error.has(t.id) ?? false;
    // Done/Error render on the active tab as well; retiring them is
    // the interaction handler's call, not the renderer's.
    return (
      <SortableTab key={t.id} id={t.id} paneId={pane.id} index={i}>
        <HeaderTab
          quiet={quiet}
          label={
            t.kind === "files"
              ? filesTabLabel(t, filesViews[t.id] === "changes")
              : terminalStripLabel(t, tabCommands[t.id])
          }
          origin={terminalOriginLabel(t)}
          fork={t.forkOf}
          forkNumber={forks?.[t.id]}
          command={tabCommandDetails(t, tabCommands[t.id])}
          icon={
            <ReadingTabIcon terminalId={t.id}>
              <TabIcon tab={t} />
            </ReadingTabIcon>
          }
          active={isActive}
          stripKey={terminalStripKey(t.id)}
          pinned={t.pinned}
          shimmer={
            (paneStatus?.running.has(t.id) ?? false) ||
            (!!t.historyKey && t.historyKey in claudeSwitches)
          }
          done={isDone}
          waiting={isWaiting}
          error={isError}
          agentStatus={paneAgentStatus(paneStatus, t.id)}
          account={
            switchAccount && isClaudeTab(t) ? (
              <TabClaudeAccountRow projectName={projectName} terminalId={t.id} />
            ) : isCodexTab(t) ? (
              <TabCodexAccountRow projectName={projectName} terminalId={t.id} />
            ) : undefined
          }
          popup={t.kind === "app" ? undefined : tabPopup(newTabProject, t.actionName)}
          color={t.color}
          trailing={
            <>
              <CommandMarkIcon mark={tabCommandMark(t, tabCommands[t.id])} />
              <SharedTabMark terminalId={t.id} />
              <SendLaterTabMark historyKey={t.historyKey} />
              {t.closeWhenDone && <CloseWhenDoneMark />}
              {t.kind === "commands" && <SkillsUnsavedMark tabId={t.id} />}
              <ReadingTabProgress terminalId={t.id} />
              {!isActive && isTerminalTab(t) && <UnsentTabMark terminalId={t.id} />}
            </>
          }
          onClick={(e) => {
            activateTab(i);
            scrollTabIntoView(e.currentTarget);
          }}
          onClose={() => onCloseTerminal(pane.id, i)}
          onContextMenu={(e) => {
            e.preventDefault();
            setTabMenu({ paneId: pane.id, tabIdx: i, x: e.clientX, y: e.clientY });
          }}
        />
      </SortableTab>
    );
  };

  const windowFullscreen = useIsFullscreen();
  const containerClass = fullscreen
    ? "fixed inset-0 z-50 flex flex-col overflow-hidden bg-[var(--terminal-bg)]"
    : "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden border-t border-x border-[var(--border)]";

  const headerClass = `flex items-center gap-0.5 bg-[var(--terminal-header)] ${paneHeaderPadding(
    fullscreen,
    isMac,
    windowFullscreen,
  )} border-b-1 ${
    focused && canClose
      ? "border-b-[var(--accent-cyan)]"
      : "border-b-[var(--terminal-header-hover)]"
  }`;

  return (
    <div
      className={containerClass}
      data-terminal-pane
      data-focused-pane={visible && focused ? "" : undefined}
      onMouseDownCapture={() => onFocusPane(pane.id)}
    >
      <div data-pane-header className={headerClass}>
        {/* The tabs are only as wide as they need, so + follows the last one and
            stays at the end once they scroll. */}
        <div ref={tabsRef} className="flex min-w-0 flex-1 items-center gap-0.5">
        <div className="relative flex min-w-0 items-center">
          <div
            ref={scrollRef}
            className="no-scrollbar flex min-w-0 items-center gap-0.5 overflow-x-auto"
          >
          <TabStrip paneId={pane.id} tabIds={tabIds} sortedIds={tabIds.slice(pinned)}>
            {pinned > 0 && (
              <PinnedTabs
                ref={pinnedRef}
                paneId={pane.id}
                tabIds={tabIds.slice(0, pinned)}
                held={heldWidth > 0}
                divided={services.length > 0 || pane.tabs.length > pinned}
              >
                {pane.tabs.slice(0, pinned).map(renderTab)}
              </PinnedTabs>
            )}
            {hasMultipleServices && (
              <HeaderTab
                quiet={quiet}
                label="All"
                icon={<Columns2 size={14} />}
                active={isAllActive}
                stripKey={ALL_STRIP_KEY}
                onClick={(e) => {
                  onFocusService(pane.id, ALL_SERVICES);
                  scrollTabIntoView(e.currentTarget);
                }}
              />
            )}
            {services.map((svc) => {
              const isActive = activeServiceName === svc.name;
              return (
                <HeaderTab
                  quiet={quiet}
                  key={`svc:${svc.name}`}
                  label={svc.name}
                  icon={<ZapIcon />}
                  active={isActive}
                  stripKey={serviceStripKey(svc.name)}
                  wideLabel
                  trailing={
                    <ServiceTabState
                      service={svc}
                      projectName={projectName}
                      paneId={pane.id}
                      onShowErrors={() => {
                        onFocusService(pane.id, svc.name);
                        useServiceLogs.getState().setFilter(svc.sessionKey, "error");
                      }}
                      onOpenMenu={(e) => setServiceMenu({ name: svc.name, x: e.clientX, y: e.clientY })}
                    />
                  }
                  onClick={(e) => {
                    onFocusService(pane.id, svc.name);
                    scrollTabIntoView(e.currentTarget);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setServiceMenu({ name: svc.name, x: e.clientX, y: e.clientY });
                  }}
                />
              );
            })}
            {services.length > 0 && pane.tabs.length > pinned && <StripDivider />}
            {pane.tabs.slice(pinned).map((t, k) => renderTab(t, pinned + k))}
          </TabStrip>
          </div>
          <ScrollFadeEdges
            canScrollLeft={canScrollLeft}
            canScrollRight={canScrollRight}
            from="from-[var(--terminal-header)]"
            leftInset={heldWidth}
          />
          {stripOverflow.left.length > 0 && (
            <TabOverflowChip
              side="left"
              entries={stripOverflow.left}
              inset={heldWidth}
              onSelect={stripOverflow.select}
            />
          )}
          {stripOverflow.right.length > 0 && (
            <TabOverflowChip side="right" entries={stripOverflow.right} onSelect={stripOverflow.select} />
          )}
        </div>
        <AddTerminalButton
          project={newTabProject}
          onAddTerminal={(shell) => onAddTerminal(pane.id, shell)}
          onRunCommand={(command, shell) => onRunCommand(pane.id, command, shell)}
          onOpenAgent={(launch) => onLaunchAgent(pane.id, launch)}
          onRunAction={(action, opts) => onRunAction(pane.id, action, opts)}
          onResumeSession={onResumeSession}
          recent={recentChats}
          openRequested={newTabPaneId === pane.id}
          onOpenRequestHandled={onNewTabHandled}
        />
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {!pagePanel && (
            <>
              {composerSession && <ConversationViewToggle />}
              <PaneHeaderActions
                folded={folded}
                actions={paneActions}
                activeTab={activeUtilityTab}
                pullsToReview={pullsToReview}
                onRun={runPaneAction}
                onSplit={(direction) => onSplit(pane.id, direction)}
                layouts={{
                  projectName,
                  actions: newTabProject.actions,
                  services: layouts.services,
                  capture: layouts.capture,
                  onOpen: layouts.open,
                }}
              />
              <Tooltip
                content={fullscreen ? "Exit fullscreen" : "Fullscreen"}
                side="bottom"
                align="end"
              >
                <IconBtn
                  onClick={() => onToggleFullscreen(pane.id)}
                  ariaLabel={fullscreen ? "Exit fullscreen" : "Fullscreen"}
                >
                  {fullscreen ? <ShrinkIcon /> : <ExpandIcon />}
                </IconBtn>
              </Tooltip>
            </>
          )}
          {canClose && (
            <Tooltip
              content={closePaneTooltip(pane.tabs, runningAgentCount(pane.tabs, paneStatus?.running))}
              side="bottom"
              align="end"
            >
              <IconBtn onClick={() => onClosePane(pane.id)} ariaLabel="Close pane">
                <XIcon />
              </IconBtn>
            </Tooltip>
          )}
        </div>
      </div>
      <div
        className={`relative flex min-h-0 min-w-0 flex-1 overflow-hidden ${isAllActive ? "divide-x divide-[var(--border)]" : ""}`}
      >
        <PaneEdgeDropZones
          paneId={pane.id}
          // Services show in the first pane, so a new pane left of it would take them.
          allowLeft={services.length === 0}
          canSplitOff={splitOff}
        />
        {searchActive && (!activeTerm || isTerminalTab(activeTerm)) && (
          <TerminalSearchBar
            key={`${pane.id}:${activeServiceName ?? activeTerm?.id ?? "empty"}`}
            filterMode={filterMode}
            matchCount={matchCount}
            onFind={(query, direction, options) => onFindInPane(pane.id, query, direction, options)}
            onWatchResults={(onResults) => onWatchFindInPane(pane.id, onResults)}
            onFilterChange={(query) => onFilterInPane(pane.id, query)}
            onToggleFilterMode={onToggleFilterMode}
            onClose={onCloseSearch}
            request={searchRequest}
          />
        )}
        {services.map((svc) => {
          const isVisible = isAllActive || activeServiceName === svc.name;
          return (
            <div
              key={`svc:${svc.name}`}
              className={
                isVisible
                  ? `flex min-h-0 flex-1 flex-col overflow-hidden ${isAllActive ? "min-w-40" : "min-w-0"}`
                  : "hidden"
              }
            >
              <ServiceLogFilterBar
                projectName={projectName}
                service={svc.name}
                cmd={svc.cmd}
                sessionKey={svc.sessionKey}
              />
              <Pane
                ref={(el) => onRegisterServiceHandle(svc.name, el)}
                sessionKey={svc.sessionKey}
                output={svc.output}
                visible={visible && isVisible}
                fontSize={fontSize}
                themeOverride={themeOverride}
                cwd={svc.cwd}
                pages={pages}
                sshRoot={sshRoot}
                label={svc.name}
                labelLead={
                  <span className="terminal-accents contents">
                    <ServiceStateDot
                      exited={svc.exited}
                      exitCode={svc.exitCode}
                      readiness={svc.readiness}
                      restarting={svc.restarting}
                    />
                    <ServiceReadyBadge
                      readiness={svc.readiness}
                      waitingFor={svc.waitingFor}
                      readyError={svc.readyError}
                    />
                  </span>
                }
                labelHint={svc.cmd}
                labelDetail={svc.cmd ? <ServiceCommand cmd={svc.cmd} /> : undefined}
                labelActions={
                  <ServiceColumnActions
                    projectName={projectName}
                    paneId={pane.id}
                    name={svc.name}
                    sessionKey={svc.sessionKey}
                    ports={svc.ports ?? []}
                    configuredPort={svc.configuredPort}
                    exited={svc.exited ?? false}
                    onShowPorts={
                      isAllActive
                        ? (e) => setServiceMenu({ name: svc.name, x: e.clientX, y: e.clientY })
                        : undefined
                    }
                    onRestart={() => onRestartService(svc.name)}
                    onStop={() => onStopService(svc.name)}
                    onEdit={onEditService ? () => onEditService(svc.name) : undefined}
                  />
                }
                onLabelClick={
                  isAllActive
                    ? () => onFocusService(pane.id, svc.name)
                    : undefined
                }
              />
              {!sshRoot && <TerminalStorageFull id={svc.sessionKey} visible={visible && isVisible} />}
              {svc.exited && (
                <ServiceExitBar
                  projectName={projectName}
                  name={svc.name}
                  cmd={svc.cmd}
                  sessionKey={svc.sessionKey}
                  exitCode={svc.exitCode ?? null}
                  restarting={svc.restarting}
                  gaveUpAfter={svc.gaveUpAfter}
                  visible={visible && isVisible}
                  onRestart={() => onRestartService(svc.name)}
                />
              )}
            </div>
          );
        })}
        {pane.tabs.map((t, i) => {
          const isActive = activeServiceName === null && i === terminalIdx;
          return (
            <div
              key={t.id}
              onPlayCapture={(e) => followTabSound(e.target as HTMLMediaElement, { projectName, terminalId: t.id })}
              className={
                isActive
                  ? "relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
                  : "hidden"
              }
            >
              {t.kind === "browser" ? (
                IS_MIRROR_WINDOW ? (
                  <BrowserMirrorPlaceholder projectName={projectName} tabId={t.id} />
                ) : (
                  <BrowserPane
                    id={t.id}
                    projectName={projectName}
                    projectLabel={projectLabel}
                    active={visible && isActive}
                    services={browserServices}
                  />
                )
              ) : t.kind === "memory" ? (
                <MemoryView
                  projectName={projectName}
                  visible={visible && isActive}
                  focused={focused}
                  target={memoryTarget}
                />
              ) : t.kind === "toolkit" ? (
                <TabErrorBoundary id={t.id} scope="toolkit" focused={visible && focused && isActive}>
                  <ToolkitView
                    project={projectName}
                    cwd={interactiveCwd}
                    visible={visible && isActive}
                    focused={focused}
                  />
                </TabErrorBoundary>
              ) : t.kind === "files" ? (
                <TabErrorBoundary id={t.id} scope="files" focused={visible && focused && isActive}>
                  <FilesPane
                    key={interactiveCwd}
                    tabId={t.id}
                    paneId={pane.id}
                    projectRoot={interactiveCwd}
                    projectName={projectName}
                    active={visible && isActive}
                    focused={focused}
                  />
                </TabErrorBoundary>
              ) : t.kind === "commands" ? (
                <TabErrorBoundary id={t.id} scope="commands" focused={visible && focused && isActive}>
                  <CommandsTab
                    tabId={t.id}
                    projectName={projectName}
                    projectLabel={projectLabel}
                    visible={visible && isActive}
                    focused={visible && focused && isActive}
                  />
                </TabErrorBoundary>
              ) : t.kind === "todos" ? (
                <TabErrorBoundary id={t.id} scope="todos" focused={visible && focused && isActive}>
                  <ProjectTodosTab projectName={projectName} projectLabel={projectLabel} visible={visible && isActive} />
                </TabErrorBoundary>
              ) : t.kind === "notes" ? (
                <TabErrorBoundary id={t.id} scope="notes" focused={visible && focused && isActive}>
                  <NotesView projectName={projectName} visible={visible && isActive} focused={visible && focused && isActive} />
                </TabErrorBoundary>
              ) : t.kind === "pulls" ? (
                <TabErrorBoundary id={t.id} scope="pulls" focused={visible && focused && isActive}>
                  <ProjectPullsTab
                    projectName={projectName}
                    projectRoot={interactiveCwd}
                    visible={visible && isActive}
                    onRunCommand={(command) => onRunCommand(pane.id, command)}
                    onRead={(pull) => onReadPull(pull, pane.id)}
                  />
                </TabErrorBoundary>
              ) : t.kind === "pull" && t.pull ? (
                <TabErrorBoundary id={t.id} scope="pull" focused={visible && focused && isActive}>
                  <PullChangesTab
                    projectName={projectName}
                    projectRoot={interactiveCwd}
                    pull={t.pull}
                    visible={visible && isActive}
                    focused={visible && focused && isActive}
                  />
                </TabErrorBoundary>
              ) : t.kind === "app" ? (
                <TabErrorBoundary id={t.id} scope="app" name={t.label} focused={visible && focused && isActive}>
                  <AppTabView
                    tabId={t.id}
                    project={projectName}
                    actionName={t.actionName ?? ""}
                    action={t.actionName ? findActionByPath(newTabProject.actions, t.actionName) : null}
                    label={t.label}
                    active={visible && isActive}
                  />
                </TabErrorBoundary>
              ) : t.kind === "automations" ? (
                <TabErrorBoundary id={t.id} scope="automations" focused={visible && focused && isActive}>
                  <div className="flex min-h-0 flex-1 flex-col bg-[var(--bg-primary)]">
                    <div className={`${SUBPAGE_COLUMN} flex min-h-0 flex-1 flex-col`}>
                      <ScheduledView
                        project={projectName}
                        visible={visible && isActive}
                        focused={focused}
                      />
                    </div>
                  </div>
                </TabErrorBoundary>
              ) : (
                <>
                  <InteractiveTab
                    terminalId={t.id}
                    visible={visible && isActive}
                    covered={showsConversation && t.id === composerTab?.id}
                    fontSize={fontSize}
                    themeOverride={themeOverride}
                    cwd={interactiveCwd}
                    pages={pages}
                    finding={searchActive && isActive}
                    sshRoot={sshRoot}
                    paneRef={(el) => onRegisterTerminalHandle(t.id, el)}
                  />
                  {showsConversation && t.id === composerTab?.id && (
                    <TabConversation
                      paneId={pane.id}
                      terminalId={t.id}
                      historyKey={t.historyKey ?? t.id}
                      projectName={projectName}
                      cwd={interactiveCwd}
                      sshRoot={sshRoot}
                      session={composerSession}
                      launchCmd={t.resumeCmd ?? t.startCmd}
                      startCmd={t.startCmd}
                      forkedFrom={forkedFromOf(t.startCmd, composerSession.sessionId)}
                      status={composerStatus}
                      visible={visible}
                      focused={focused}
                      onReviewChanges={onReviewChanges}
                      label={terminalDisplayLabel(t)}
                      canFork={composerForkable}
                      canForkCopy={composerForkable && canForkIntoCopy}
                      onFork={onForkTerminal}
                      onForkCopy={onForkTerminalIntoCopy}
                      onSwitchAccount={isClaudeTab(t) ? switchAccount : undefined}
                      onContinueIn={handoffSourceOf(t) ? onContinueInAgent : undefined}
                      projectLabel={projectLabel}
                      onOpenChat={onOpenChat}
                      forks={forkMarksOf?.(t)}
                      recent={agentSessionsReadable ? recentChats : undefined}
                    />
                  )}
                  {t.historyKey && <ClaudeSwitchOverlay tabKey={t.historyKey} />}
                </>
              )}
            </div>
          );
        })}
      </div>
      {composerSession && (
        // Zero-height rail on the seam between the terminal and the composer,
        // so the pill can hang below the terminal's clipped content box.
        <div className="relative h-0">
          <TerminalCopyAnswerOverlay
            projectName={projectName}
            session={composerSession}
            // Hidden only while the agent is visibly producing the next
            // answer. Anything else — waiting, done, error, or no status
            // reported at all — leaves the last answer worth copying.
            show={composerStatus?.state !== "working" && !showsConversation}
          />
        </div>
      )}
      {composerTab && composerEnded === undefined && isClaudeTab(composerTab) && (
        <LimitStopBar
          projectName={projectName}
          terminalId={composerTab.id}
          onContinue={switchAccount ? (account, label) => switchAccount(composerTab.id, account, label) : undefined}
          inConversation={showsConversation}
          visible={visible}
          onContinueIn={
            onContinueInAgent && handoffSourceOf(composerTab)
              ? (agent) => onContinueInAgent(composerTab.id, agent)
              : undefined
          }
        />
      )}
      {composerTab && !sshRoot && <TerminalStorageFull key={`storage:${composerTab.id}`} id={composerTab.id} visible={visible} />}
      {composerTab && composerEnded !== undefined ? (
        <TerminalEndedBar
          targetLabel={terminalDisplayLabel(composerTab)}
          exitCode={composerEnded}
          onRestart={IS_MIRROR_WINDOW ? undefined : () => onRestartTerminal(composerTab.id)}
          onClose={
            composerTab.pinned
              ? undefined
              : () => {
                  const idx = pane.tabs.findIndex((t) => t.id === composerTab.id);
                  if (idx >= 0) onCloseTerminal(pane.id, idx);
                }
          }
        />
      ) : composerTab &&
        composerOpen && (
          // Keyed by terminal id so each terminal keeps its own draft and the
          // input refocuses when the active terminal changes.
          <TerminalComposer
            key={composerTab.id}
            terminalId={composerTab.id}
            historyKey={composerTab.historyKey ?? composerTab.id}
            projectName={projectName}
            shown={visible}
            focused={focused}
            targetLabel={terminalDisplayLabel(composerTab)}
            agent={composerAgent}
            agentStarted={composerStarted}
            terminals={allTerminals}
            session={composerSession}
            cwd={interactiveCwd}
            launchCmd={composerTab.startCmd ?? composerTab.resumeCmd}
            actionName={composerTab.actionName}
            fontSize={fontSize}
            canFork={composerForkable}
            onFork={(prompt) => onForkTerminal(pane.id, composerTab.id, undefined, undefined, prompt)}
            canForkCopy={composerForkable && canForkIntoCopy}
            onForkCopy={() =>
              onForkTerminalIntoCopy(pane.id, composerTab.id, terminalDisplayLabel(composerTab))
            }
            onSubmit={(input, now) =>
              !(composerAgentTarget && heldFromShell(composerAgentTarget)) &&
              !(showsConversation && heldFromPanel(composerTab.id, composerSession.provider)) &&
              onSubmitInput(composerTab.id, input, now)
            }
            onFocusTerminal={() => onFocusTerminalInput(composerTab.id)}
            inChat={showsConversation}
            agentWaiting={composerStatus?.state === "needs-you"}
            agentWorking={composerStatus?.state === "working"}
            onRunInDuplicates={onRunInDuplicates}
            onOpenMemorySession={onOpenMemorySession}
            memory={composerTab.memory}
            onDetachMemory={() => onDetachMemory(composerTab.id)}
          />
        )}
      {tabMenu && (() => {
        const targetPane = pane.id === tabMenu.paneId ? pane : null;
        const tab = targetPane?.tabs[tabMenu.tabIdx];
        if (!tab) return null;
        const forkable = isTerminalTab(tab) && canForkSession(tab.resumeCmd);
        const seenKeys = paneStatus?.seen.get(tab.id);
        const unreadAgent = !seenKeys && isTerminalTab(tab) ? unreadAgentOf(tab, paneStatus) : null;
        const pause = paneAgentStatus(paneStatus, tab.id)?.pause;
        const agentSource = onContinueInAgent && isTerminalTab(tab) ? handoffSourceOf(tab) : null;
        return (
          <TabContextMenu
            x={tabMenu.x}
            y={tabMenu.y}
            pinned={tab.pinned === true}
            canShare={isTerminalTab(tab)}
            onShare={() =>
              useTabShares.getState().openShareDialog({
                terminalId: tab.id,
                project: projectName,
                label: terminalDisplayLabel(tab),
                anchor: { left: tabMenu.x, top: tabMenu.y, right: tabMenu.x, bottom: tabMenu.y },
              })
            }
            onCopyLink={
              isTerminalTab(tab) && tab.historyKey
                ? () => void copyLink(tabLink(projectName, tab.historyKey!))
                : undefined
            }
            onToggleMiniView={
              isTerminalTab(tab) && MINI_VIEWS_HERE
                ? () =>
                    toggleMiniView({
                      termId: tab.id,
                      project: projectName,
                      label: terminalDisplayLabel(tab),
                      agent: detectAICLI(tab.startCmd ?? tab.resumeCmd),
                    })
                : undefined
            }
            miniViewKept={isMiniViewKept(tab.id)}
            canFork={forkable}
            canForkCopy={forkable && canForkIntoCopy}
            others={otherClosableTabs(targetPane.tabs, tab.id).length}
            toTheRight={otherClosableTabs(targetPane.tabs, tab.id, "right").length}
            onRename={() => setRenamingTabIdx(tabMenu.tabIdx)}
            canRestoreSessionTitle={
              isTerminalTab(tab) &&
              !followsAgentTitle(tab) &&
              !!agentSessionOf(tab)
            }
            onRestoreSessionTitle={() =>
              onRestoreSessionTitle(tabMenu.paneId, tabMenu.tabIdx)
            }
            onTogglePin={() => onTogglePinTab(tabMenu.paneId, tabMenu.tabIdx)}
            onMarkUnread={
              seenKeys
                ? () => {
                    unreadHold.hold(tab.id);
                    markAgentUnread(projectName, { keys: seenKeys });
                  }
                : unreadAgent
                ? () => {
                    unreadHold.hold(tab.id);
                    markTabUnread(projectName, tab.id, unreadAgent);
                  }
                : undefined
            }
            onFinishPause={pause ? () => finishPaused(projectName, pause) : undefined}
            onFork={() => onForkTerminal(tabMenu.paneId, tab.id)}
            onForkCopy={() =>
              onForkTerminalIntoCopy(
                tabMenu.paneId,
                tab.id,
                terminalDisplayLabel(tab),
              )
            }
            tellWhen={
              isTerminalTab(tab) ? (
                <TellWhenItem projectName={projectName} terminalId={tab.id} onClose={() => setTabMenu(null)} />
              ) : undefined
            }
            viewMenu={
              conversationSessionOf(tab, projectName, agentSessionsReadable) ? (
                <TabViewSubmenu onClose={() => setTabMenu(null)} />
              ) : undefined
            }
            accountMenu={
              switchAccount && isClaudeTab(tab) ? (
                <TabClaudeAccountSubmenu
                  projectName={projectName}
                  terminalId={tab.id}
                  working={paneStatus?.running.has(tab.id) ?? false}
                  waiting={paneStatus?.waiting.has(tab.id) ?? false}
                  onPick={(account, label) => switchAccount(tab.id, account, label)}
                  onClose={() => setTabMenu(null)}
                />
              ) : undefined
            }
            continueMenu={
              onContinueSessionOn && handoffSessionOf(tab) ? (
                <TabContinueOnSubmenu
                  projectName={projectName}
                  byMemory={handoffSessionOf(tab)?.byMemory}
                  onPick={(target) => onContinueSessionOn(tab.id, target)}
                  onClose={() => setTabMenu(null)}
                />
              ) : undefined
            }
            phoneMenu={
              isTerminalTab(tab) ? (
                <TabOpenOnPhoneMenu
                  projectName={projectName}
                  terminalId={tab.id}
                  onClose={() => setTabMenu(null)}
                />
              ) : undefined
            }
            agentMenu={
              agentSource ? (
                <TabContinueInSubmenu
                  targets={otherAgents(agentSource.provider)}
                  onPick={(agent) => onContinueInAgent?.(tab.id, agent)}
                  onClose={() => setTabMenu(null)}
                />
              ) : undefined
            }
            moveMenu={
              isTerminalTab(tab) && !IS_MIRROR_WINDOW ? (
                <TabMoveToSubmenu
                  projectName={projectName}
                  terminalId={tab.id}
                  onClose={() => setTabMenu(null)}
                />
              ) : undefined
            }
            onMoveToNewPane={
              splitOff ? (edge) => onMoveToNewPane(targetPane.id, tab.id, targetPane.id, edge) : undefined
            }
            onKeepOpen={tab.closeWhenDone && (() => onKeepOpen(tab.id))}
            onCloseTab={() => onCloseTerminal(tabMenu.paneId, tabMenu.tabIdx)}
            onCloseAround={(reach) => onCloseOtherTerminals(tabMenu.paneId, tabMenu.tabIdx, reach)}
            onClose={() => setTabMenu(null)}
          />
        );
      })()}
      {serviceMenu && (() => {
        const svc = services.find((s) => s.name === serviceMenu.name);
        if (!svc) return null;
        return (
          <ServiceTabContextMenu
            x={serviceMenu.x}
            y={serviceMenu.y}
            ports={svc.ports ?? []}
            projectName={projectName}
            service={svc.name}
            paneId={pane.id}
            onRestart={() => onRestartService(svc.name)}
            onStop={() => onStopService(svc.name)}
            onClose={() => setServiceMenu(null)}
          />
        );
      })()}
      <RenameModal
        open={renamingTabIdx !== null}
        title="Rename tab"
        withEmoji={
          renamingTabIdx !== null &&
          !!pane.tabs[renamingTabIdx] &&
          isTerminalTab(pane.tabs[renamingTabIdx])
        }
        initialValue={
          renamingTabIdx !== null && pane.tabs[renamingTabIdx]
            ? tabNameToEdit(pane.tabs[renamingTabIdx])
            : ""
        }
        initialEmoji={
          renamingTabIdx !== null ? pane.tabs[renamingTabIdx]?.emoji ?? "" : ""
        }
        onClose={() => setRenamingTabIdx(null)}
        onSubmit={(value, emoji) => {
          if (renamingTabIdx !== null)
            onRenameTerminal(pane.id, renamingTabIdx, value, emoji);
        }}
      />
      {undoTurns && <UndoTurnPicker projectName={projectName} terminalId={undoTurns} onClose={() => setUndoTurns(null)} />}
    </div>
  );
}

// Memoize so divider drag (which only touches nodes along the split
// path) doesn't re-render panes whose leaf reference is stable. Parent
// must pass stable callback references for this to take effect.
export const PaneView = memo(PaneViewImpl);
