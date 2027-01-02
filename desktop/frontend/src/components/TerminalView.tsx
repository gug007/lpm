import { useState, useEffect, useMemo, useRef, useCallback, useImperativeHandle } from "react";
import { toast } from "../notifications/toast";
import { FocusMainWindow, RemoteSetTerminalLabels } from "../../bridge/commands";
import { IS_MIRROR_WINDOW, requestRunInDuplicates } from "../mirror";
import { MINI_VIEWS_HERE, keepMiniView } from "../miniViewToggle";
import { chordLabel } from "../keys";

import { disposePaneSession, serviceSessionKey, type PaneHandle } from "./Pane";
import { disposeInteractivePaneSession, isInteractivePaneSessionDead, type InteractivePaneHandle } from "./InteractivePane";
import {
  ALL_SERVICES,
  collectPanes,
  collectTerminals,
  findTerminalLocation,
  servicesPaneId,
  isTabPinned,
  isTerminalTab,
  type TerminalInstance,
  type AdoptedTabOpts,
  type AppTabSeed,
} from "../paneTree";
import { agentSessionOf, resumableSessionOf } from "../agentSession";
import { resumeCmdFor, type AgentSessionSummary } from "../agentSessions";
import { providerMeta } from "../agentStatus";
import { cleanPrompt } from "../sessionText";
import { findIntents } from "../store/conversationFindIntent";
import { copyLastAnswer } from "../hooks/useCopyLastAnswer";
import { readLastAnswer } from "../tts/readLastAnswer";
import { forkNumbers } from "../forkNumbers";
import { remoteTabOf, sameRemoteTabs, type RemoteTab } from "../remoteTabs";
import { useShallow } from "zustand/react/shallow";
import { listenForTerminalCommands, useTerminalCommands } from "../store/terminalCommands";
import { terminalStripLabel } from "../tabCommand";
import { scanMemoryInvocation } from "../terminalMemory";
import { forkMarksOf } from "../conversation/forkMarks";
import type { UseTerminalsResult } from "../hooks/terminals/types";
import { useRecentChats } from "../hooks/terminals/useRecentChats";
import { notePromptSent } from "../conversation/pending";
import { PaneLayout } from "./PaneLayout";
import { TerminalTabDnd } from "./TerminalTabDnd";
import { BulkDuplicateDialog, type DuplicatePromptSeed, type RunPromptHere } from "./BulkDuplicateDialog";
import type { ServiceTabInfo, StatusKind } from "./PaneView";
import { readyStateKey, readyStateOf, type ServiceReadyState } from "../serviceReadyState";
import { restartStateKey, restartStateOf, type ServiceRestartState } from "../serviceRestart";
import type { PaneStatus } from "../hooks/usePaneStatus";
import { clearSeenStatus } from "../clearSeenStatus";
import { notePinnedTab } from "../pinnedTabNote";
import { pressInBrowser, type BrowserKey } from "../browserKeys";
import { stepTerminalFontSize } from "../terminalFontSizeStep";
import { type TerminalThemeName, getTerminalThemeColors, terminalThemeCssVars, terminalXtermTheme } from "../terminal-themes";
import { TerminalIcon } from "./icons";
import {
  resolveUtilityTabAction,
  type UtilityReturn,
  type UtilityTabKind,
} from "./terminal/utilityTabToggle";
import { useKeyboardShortcut } from "../hooks/useKeyboardShortcut";
import { AGENT_TAB_VIEW_CHORD, conversationSessionOf, tabChatOf, toggleAgentTabView } from "../conversation/agentTabView";
import { isSwitchingModel } from "../hooks/useAgentModelSwitch";
import { usePaneNavKeys } from "../hooks/usePaneNavKeys";
import { useServicePorts } from "../hooks/useServicePorts";
import { linkedPorts, movedFromPort } from "../servicePorts";
import { useTerminals, type StartedTab, type TerminalStartOpts } from "../hooks/useTerminals";
import type { LaunchpadProject } from "../hooks/useLaunchpad";
import type { RunActionOpts } from "../hooks/useProjectActions";
import { nextId } from "../hooks/terminals/util";
import { buildGeneratorRunCommand } from "../generatorRun";
import { type PersistedHistoryEntry } from "../terminals";
import { getSettings, saveSettings, useSettingsStore } from "../store/settings";
import { useAppStore } from "../store/app";
import { duplicateBeside } from "../store/sideBySide";
import { useComposerStore } from "../store/composer";
import { useFilesFocus, type FilesAsk, type FilesView } from "../store/filesFocus";
import { useFilesView } from "../store/filesView";
import { forgetComposerDraft } from "../store/composerDrafts";
import { useTabForks } from "../store/tabForks";
import { useTerminalTitles } from "../store/terminalTitles";
import { useTakeIns } from "../hooks/terminals/useTakeIns";
import { titleLookupsEnabled } from "../hooks/terminals/useAgentSessionTitles";
import { useContinueInAgent } from "../hooks/terminals/useContinueInAgent";
import { useContinueOnRequest } from "../hooks/terminals/useContinueOnRequest";
import { isClaudeTab } from "../claudeTab";
import { useAskedAccountSwitch } from "../hooks/useAskedAccountSwitch";
import { useClaudeTabMoveRequests } from "../store/claudeTabMoves";
import { usePublishProjectClaudeTabs } from "../store/projectClaudeTabs";
import { registerProjectRestart } from "../agentRestarts";
import { registerProjectSubmit, useTerminalTargets } from "../store/terminalTargets";
import { useTTSHotkeys } from "../hooks/useTTSHotkeys";
import { joinAbs } from "../path";
import { isAICLI, type ActionInfo } from "../types";
import { agentTabCommand, type RemoteAgentLaunch } from "../remoteAgentTabs";
import { useBrowserTabNames } from "../hooks/terminals/useBrowserTabNames";
import { useChatRequest } from "../hooks/terminals/useChatRequest";
import { useNewTabRequest } from "../hooks/terminals/useNewTabRequest";
import { useServiceTabFallback } from "../hooks/terminals/useServiceTabFallback";
import { NewTerminalButton } from "./terminal/NewTerminalButton";
import { RestoringPane } from "./terminal/RestoringPane";
import { TerminalCommandRuns } from "./terminal/TerminalCommandRuns";
import { keepsFullscreen } from "./terminal/fullscreenPane";
import { usePaneFind } from "../hooks/usePaneFind";
import { BROWSER_IN_APP } from "../portLinks";
import { isPeerName } from "../peer/markers";
import { useServiceLogs } from "../hooks/useServiceLogs";
import { retainPeerSession } from "../peer/retainedSessions";
import { useHostFollows } from "../peer/useHostFollows";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { useCommandsOpen } from "../store/commandsOpen";
import { useMemoryOpen } from "../store/memoryOpen";
import { tellPhoneOfDraft } from "../store/restoredDrafts";
import { useToolkitOpen } from "../store/toolkitOpen";
import { useTodosOpen } from "../store/todosOpen";
import { blockingDialogOpen } from "./ui/blockingDialog";
import { isPendingClose } from "../pendingClose";
import { takeMoving } from "../movingTabs";
import type { SavedLayoutNode } from "../savedLayouts";
import { useClaudeSwitches } from "../store/claudeSwitches";
import { DEFAULT_SHELL } from "../shells";

const ZOOM_KEYS: Record<string, { key: BrowserKey; step: number }> = {
  "=": { key: "zoomIn", step: 1 },
  "+": { key: "zoomIn", step: 1 },
  "-": { key: "zoomOut", step: -1 },
  "0": { key: "zoomReset", step: 0 },
};

// Everything a terminal leaves behind in this window once it's really gone.
function dropTerminalSession(id: string) {
  disposeInteractivePaneSession(id);
  forgetComposerDraft(id);
}

interface TerminalViewProps {
  projectName: string;
  // What the user calls the project, for the + popup's prompt history.
  projectLabel: string;
  projectRoot: string;
  services: ({ name: string; cmd?: string; cwd?: string; port?: number; exited?: boolean; exitCode?: number | null } & ServiceReadyState &
    ServiceRestartState)[];
  terminalTheme: TerminalThemeName;
  onTerminalCountChange?: (count: number) => void;
  fontSize: number;
  paneStatus?: PaneStatus;
  visible?: boolean;
  // On screen, though maybe hidden behind an empty-state placeholder: the tab
  // shortcuts stay live there so ⌘⇧E / ⌘⇧J can open the first tab.
  onScreen?: boolean;
  // False for a side-by-side column the user isn't working in: still drawn, but
  // its shortcuts belong to the focused one.
  keysActive?: boolean;
  onResumeSession?: () => void;
  // The project's actions: an agent picked from + opens through the project's
  // own button for it when there is one.
  actions?: ActionInfo[];
  // A project action started from the + popup.
  onRunAction: (action: ActionInfo, opts?: RunActionOpts) => void;
  // Opens a service's form; absent where services can't be edited.
  onEditService?: (serviceName: string) => void;
  ref?: React.Ref<TerminalViewHandle>;
}

export interface TerminalViewHandle {
  createTerminal(background?: boolean, shell?: string, typed?: string): void;
  // ⌘T. False when the "Pick agent and model on +" popup has no pane to open on
  // and the caller's own empty state should show it.
  openNewTab(asLauncher?: boolean): boolean;
  // An agent picked from an empty state's popup, in the focused pane.
  openAgent(launch: RemoteAgentLaunch): void;
  // A saved layout picked from an empty state.
  openLayout(root: SavedLayoutNode): void;
  // A command typed into an empty state's popup, run in a new terminal.
  runCommand(command: string, shell?: string): void;
  createTerminalWithCmd(label: string, cmd: string, opts?: TerminalStartOpts): Promise<StartedTab | undefined>;
  // Adopt a peer-spawned pty as a tab (no new pty, no command injection).
  adoptTerminal(id: string, label?: string, opts?: AdoptedTabOpts): void;
  // `background`: opened for a phone, behind the tab in view.
  resumeFromHistory(entry: PersistedHistoryEntry, background?: boolean): void;
  // Goes on with a chat in the tab that has it, else in a new one.
  continueChat: UseTerminalsResult["continueChat"];
  // Submit a command into the focused pane's active terminal. Returns false
  // (with a toast) when no live terminal is focused.
  sendCommandToActive(cmd: string): boolean;
  // Terminal-tab ops relayed from a phone or a paired Mac, addressed by
  // terminal id.
  remoteCloseTerminal(id: string): void;
  remoteForkTerminal(id: string, at?: string): void;
  remoteForkIntoCopy(id: string, at?: string): void;
  // `agent` as the phone named it ("codex"); anything else does nothing.
  remoteContinueInAgent(id: string, agent: string): void;
  // Moves the tab's session to the paired computer `slug`, or a paired
  // computer's tab here (agentMoves.ts).
  remoteContinueOn(id: string, slug: string): Promise<void>;
  remoteCloseOthers(id: string): void;
  // Closes these agents' tabs behind one undo, the ones still idle.
  closeIdleTabs(ids: string[]): Promise<void>;
  remoteCloseWhenDone(id: string): void;
  remoteCloseOthersWhenDone(id: string): void;
  remoteKeepOpen(id: string): void;
  // A peer Mac closed this terminal — drop its tab (no second stop_terminal).
  removeAdoptedTerminal(id: string): void;
  // Hands a running tab to another project (tabMove.ts).
  moveTerminalOut(id: string, dest: string): Promise<void>;
  remoteRenameTerminal(id: string, label: string, emoji?: string): void;
  remoteRestoreTitle(id: string): void;
  remoteTogglePin(id: string): void;
  remoteReorderTerminals(order: string[]): void;
  remoteRestartTerminal(id: string): void;
  // Continue a Claude tab's conversation on another of this machine's accounts.
  remoteSwitchClaudeAccount(id: string, account: string): void;
  // Bring one of this project's terminals on screen, addressed by terminal id.
  focusTerminalById(id: string): void;
  // Copy the last answer of the agent in this tab, from the sidebar's agent row.
  copyLastAnswer(id: string): void;
  // Read it aloud, leaving what's on screen as it is.
  readLastAnswer(id: string): void;
  // Agent conversations live in this project's tabs, as session id → terminal id.
  liveAgentSessions(): Map<string, string>;
  // Open (or focus) the session-memory tab, from the sidebar context menu.
  openMemory(): void;
  // Open (or focus) the Notes tab, from the sidebar context menu or the palette.
  openNotesTab(): Promise<void>;
  // The Pull requests tab, and the Files tab on what it's asked for.
  openPullsTab(): Promise<void>;
  openFilesTab(ask: FilesAsk): Promise<void>;
  // Open (or focus) the Automations tab, for `lpm automations open`.
  openAutomationsTab(): Promise<void>;
  // A page of one of the project's servers, in the Browser tab already on it
  // or a new one in `paneId`.
  openBrowserAt(url: string, label?: string, paneId?: string): Promise<void>;
  // An action's app, in the tab already on it or a new one in `paneId`.
  openAppTab(seed: AppTabSeed, paneId?: string): Promise<void>;
  // A running service's output, from the palette, once the tabs are back.
  showService(name: string): void;
  // A conversation the palette's chat search found, once the tabs are back.
  openChatAt(session: AgentSessionSummary, query: string): void;
}

export function TerminalView({ projectName, projectLabel, projectRoot, services, terminalTheme, onTerminalCountChange, fontSize, paneStatus, visible = true, onScreen = visible, keysActive = true, onResumeSession, actions, onRunAction, onEditService, ref }: TerminalViewProps) {
  const duplicateProject = useAppStore(
    (s) => s.projects.find((p) => p.name === projectName) ?? null,
  );
  // An SSH project's transcripts and duplicates live on its server, out of
  // reach. A paired machine's are read and made through that machine.
  const sessionsReachable = !(duplicateProject?.isRemote ?? false);
  const localSessions = sessionsReachable && !isPeerName(projectName);
  // A paired machine that keeps a project's tabs for every Mac titles them
  // itself; one that doesn't leaves that to this Mac, as for its own projects.
  const hostFollowsTabs = useHostFollows(projectName);
  const titlesHere = localSessions || (sessionsReachable && hostFollowsTabs === false);
  // Jobs run where the project is, this Mac or a paired one — not for the
  // global terminals or an SSH project.
  const hasAutomations = sessionsReachable && duplicateProject !== null;
  const [fullscreenPaneId, setFullscreenPaneId] = useState<string | null>(null);
  // Session the Memory tab should show, bumped per request so the same session
  // can be re-opened after the tab was navigated back to its list.
  const [memoryTarget, setMemoryTarget] = useState<{ name: string; seq: number } | null>(null);
  const [focusRequest, setFocusRequest] = useState<string | null>(null);
  const [answerRequest, setAnswerRequest] = useState<{ id: string; read: boolean } | null>(null);
  const [serviceFocusRequest, setServiceFocusRequest] = useState<{ paneId: string; name: string } | null>(null);
  // Per pane and per utility tab (⌘⇧M memory, ⌘⇧K toolkit, ⌘⇧J automations):
  // the header entry the toggle was opened from, so the closing press lands
  // back there.
  const utilityReturns = useRef<Map<string, UtilityReturn>>(new Map());

  const terminalHandles = useRef<Map<string, InteractivePaneHandle>>(new Map());
  const serviceHandles = useRef<Map<string, PaneHandle>>(new Map());

  // Set from useTerminals below. submitPrompt is defined before that call (it is
  // an argument to it), so it reaches the marker through a ref.
  const noteMemoryRef = useRef<(terminalId: string, session: string | null) => void>(() => {});

  // Light up the composer's memory indicator for whatever session a prompt hands
  // the agent, and show the prompt in the tab's conversation until the agent
  // writes it down. Every route into a terminal passes through here, so an
  // invocation seeded by an action or an automation marks its tab exactly like
  // one the user typed.
  const noteInputSent = useCallback((id: string, payload: string | string[]) => {
    const found = scanMemoryInvocation(payload);
    if (found) noteMemoryRef.current(id, found.session);
    // The "/model" lpm types to open Codex's picker isn't the user's prompt.
    if (!isSwitchingModel(id)) notePromptSent(id, payload);
  }, []);

  // Deliver a seeded prompt (e.g. a duplicate's initial agent task) through the
  // same robust paste-and-submit path a manual composer send uses, so its CR
  // isn't swallowed by the agent's async redraw. Stable identity: it reads the
  // handle map by ref, so a terminal registered after mount is still reachable.
  const submitPrompt = useCallback(
    (id: string, payload: string | string[]) => {
      // Marked regardless of the return: a false result here sends the caller
      // (useCmdInject) down its raw-write fallback, which delivers the prompt
      // anyway.
      noteInputSent(id, payload);
      return terminalHandles.current.get(id)?.submitInput(payload) ?? false;
    },
    [noteInputSent],
  );

  const {
    tree,
    treeRef,
    applyTree,
    restoreSettled,
    restoring,
    focusedPaneId,
    createTerminal,
    createTerminalWithCmd,
    adoptTerminal,
    takeInTerminal,
    moveTerminalOut,
    resumeFromHistory,
    continueChat,
    forkTerminal,
    forkTerminalIntoCopy,
    addTerminalToPane,
    addBrowserToPane,
    addMemoryToPane,
    addToolkitToPane,
    addFilesToPane,
    addAutomationsToPane,
    addCommandsToPane,
    addTodosToPane,
    addNotesToPane,
    addPullsToPane,
    openPullTab,
    openAutomationsTab,
    openCommandsTab,
    openToolkitTab,
    openTodosTab,
    openNotesTab,
    openPullsTab,
    openFilesTab,
    openBrowserTab,
    openAppTab,
    closeTerminal,
    unpinAndClose,
    closeOtherTerminals,
    keepOpen,
    restartTerminal,
    restartAgent,
    switchClaudeAccount,
    continueSessionOn,
    focusTerminal,
    focusAdjacentPaneItem,
    focusService,
    renameTerminal,
    restoreSessionTitle,
    toggleTabPinned,
    reorderTerminals,
    remoteCloseTerminal,
    remoteForkTerminal,
    remoteForkIntoCopy,
    remoteCloseOthers,
    closeIdleTabs,
    remoteCloseWhenDone,
    remoteCloseOthersWhenDone,
    remoteKeepOpen,
    removeAdoptedTerminal,
    remoteRenameTerminal,
    remoteRestoreTitle,
    remoteTogglePin,
    remoteReorderTerminals,
    moveTerminal,
    moveTerminalToNewPane,
    splitPane,
    applyLayout,
    captureLayout,
    closePane,
    setRatio,
    evenOut,
    focusPane,
    ensureRootPane,
    getFocusedPane,
    getPane,
    noteTerminalMemory,
    detachTerminalMemory,
  } = useTerminals(
    projectName,
    onTerminalCountChange,
    submitPrompt,
    titleLookupsEnabled({ localSessions, titlesHere, visible }),
  );
  noteMemoryRef.current = noteTerminalMemory;
  const continueInAgent = useContinueInAgent({ projectName, tree, actions, createTerminalWithCmd });
  const remoteContinueInAgent = useCallback(
    (id: string, agent: string) => {
      if (isAICLI(agent) && sessionsReachable) void continueInAgent(id, agent);
    },
    [continueInAgent, sessionsReachable],
  );

  const remoteContinueOn = useContinueOnRequest(tree, projectName, continueSessionOn);

  const newTab = useNewTabRequest({ tree, focusedPaneId, visible, onScreen, createTerminal });
  const launchAgentInPane = useCallback(
    (paneId: string | undefined, launch: RemoteAgentLaunch) => {
      const tab = agentTabCommand(actions ?? [], launch);
      if (tab) void createTerminalWithCmd(tab.label, tab.cmd, { ...tab.opts, paneId });
    },
    [actions, createTerminalWithCmd],
  );
  const openAgent = useCallback(
    (launch: RemoteAgentLaunch) => launchAgentInPane(undefined, launch),
    [launchAgentInPane],
  );
  // A command typed into the + popup, in a new terminal named after it.
  const runCommandInPane = useCallback(
    (paneId: string | undefined, command: string, shell = DEFAULT_SHELL) =>
      void createTerminalWithCmd(command.split("\n")[0], command, { paneId, shell }),
    [createTerminalWithCmd],
  );
  const runCommand = useCallback(
    (command: string, shell?: string) => runCommandInPane(undefined, command, shell),
    [runCommandInPane],
  );
  const newTabProject = useMemo<LaunchpadProject>(
    () => ({ name: projectName, label: projectLabel, root: projectRoot, actions: actions ?? [] }),
    [projectName, projectLabel, projectRoot, actions],
  );
  // Kept the same across renders, so the panes it reaches don't redraw.
  const onRunActionRef = useRef(onRunAction);
  onRunActionRef.current = onRunAction;
  const runActionInPane = useCallback(
    (paneId: string, action: ActionInfo, opts?: RunActionOpts) => onRunActionRef.current(action, { ...opts, paneId }),
    [],
  );

  const servicesKey = services.map((s) => s.name).join(",");
  const stableServices = useMemo(() => services, [servicesKey]);
  const outputs = useServiceLogs(projectName, stableServices, visible);
  const serviceExitsKey = services
    .map((s) => (s.exited ? `${s.name}:${s.exitCode ?? ""}` : ""))
    .join(",");
  const serviceExits = useMemo(
    () => new Map(services.filter((s) => s.exited).map((s) => [s.name, s.exitCode ?? null] as const)),
    [serviceExitsKey],
  );
  const paneLayouts = useMemo(
    () => ({
      capture: captureLayout,
      open: applyLayout,
      services: stableServices.map((s) => s.name).filter((name) => !serviceExits.has(name)),
    }),
    [captureLayout, applyLayout, stableServices, serviceExits],
  );
  const serviceReadyKey = readyStateKey(services);
  const serviceReady = useMemo(
    () => new Map(services.map((s) => [s.name, readyStateOf(s)] as const)),
    [serviceReadyKey],
  );
  const serviceRestartKey = restartStateKey(services);
  const serviceRestarts = useMemo(
    () => new Map(services.map((s) => [s.name, restartStateOf(s)] as const)),
    [serviceRestartKey],
  );
  // Only the owner runs the 3s system-wide lsof port scan. A detached project is
  // mounted in both windows, so gating the mirror off avoids doubling a load the
  // freeze audit already flagged; the mirror's service tabs simply omit port
  // labels rather than running a second scanner.
  const servicePorts = useServicePorts(
    projectName,
    !IS_MIRROR_WINDOW && visible && services.length > 0,
    servicesKey,
  );

  // Ensure a root pane exists whenever there's something to host — either
  // a running service (so its tab has somewhere to live) or after the
  // user clicks the empty-state button (which calls createTerminal).
  useEffect(() => {
    if (tree || stableServices.length === 0) return;
    ensureRootPane(stableServices[0]?.name);
  }, [tree, stableServices, ensureRootPane]);
  useServiceTabFallback(tree, stableServices, focusService);

  useEffect(() => {
    if (fullscreenPaneId && !keepsFullscreen(fullscreenPaneId, !!getPane(fullscreenPaneId), focusedPaneId)) {
      setFullscreenPaneId(null);
    }
  }, [tree, fullscreenPaneId, focusedPaneId, getPane]);

  // The imported theme keeps its name when its colors change.
  const importedTheme = useSettingsStore((s) => s.terminalImportedTheme);
  const { containerStyle, xtermTheme, codeScheme } = useMemo(() => {
    const colors = getTerminalThemeColors(terminalTheme);
    if (!colors) return { containerStyle: undefined, xtermTheme: null, codeScheme: undefined };
    return {
      containerStyle: terminalThemeCssVars(colors) as React.CSSProperties,
      xtermTheme: terminalXtermTheme(colors),
      codeScheme: colors.appearance,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terminalTheme, importedTheme]);

  const serviceTabInfos: ServiceTabInfo[] = useMemo(
    () =>
      stableServices.map((svc, idx) => ({
        name: svc.name,
        output: outputs[idx] ?? "",
        sessionKey: serviceSessionKey(projectName, svc.name),
        cwd: projectRoot ? joinAbs(projectRoot, svc.cwd ?? "") : "",
        ports: linkedPorts(servicePorts[svc.name] ?? [], svc.port ?? 0, sessionsReachable),
        configuredPort: movedFromPort(servicePorts[svc.name] ?? [], svc.port ?? 0),
        exited: serviceExits.has(svc.name),
        exitCode: serviceExits.get(svc.name) ?? null,
        ...serviceReady.get(svc.name),
        ...serviceRestarts.get(svc.name),
        cmd: svc.cmd,
      })),
    [stableServices, outputs, projectName, projectRoot, servicePorts, serviceExits, serviceReady, serviceRestarts, sessionsReachable],
  );

  useBrowserTabNames({ projectName, services: serviceTabInfos, treeRef, applyTree });

  // Session keys for all service Panes owned by this TerminalView.
  // Tracked in a ref so cleanup effects can dispose xterm instances
  // without re-running on every services change.
  const serviceKeysRef = useRef<string[]>([]);

  useEffect(() => {
    const nextKeys = stableServices.map((svc) => serviceSessionKey(projectName, svc.name));
    const nextSet = new Set(nextKeys);
    for (const oldKey of serviceKeysRef.current) {
      if (!nextSet.has(oldKey)) disposePaneSession(oldKey);
    }
    serviceKeysRef.current = nextKeys;
  }, [projectName, stableServices]);

  useEffect(() => {
    return () => {
      for (const key of serviceKeysRef.current) disposePaneSession(key);
      serviceKeysRef.current = [];
    };
  }, []);

  // Dispose cached xterm sessions for terminals that leave the tree, so
  // close-tab/close-pane doesn't leak the xterm buffer and PTY listeners.
  const interactiveKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const prev = interactiveKeysRef.current;
    const next = new Set<string>();
    // Walk once while also checking membership against prev, so that
    // drags (which produce a fresh tree reference every frame with an
    // unchanged id set) can short-circuit before touching the ref.
    let sameAsPrev = true;
    if (tree) {
      for (const t of collectTerminals(tree)) {
        next.add(t.id);
        if (sameAsPrev && !prev.has(t.id)) sameAsPrev = false;
      }
    }
    if (sameAsPrev && next.size === prev.size) return;
    for (const id of prev) {
      if (!next.has(id)) {
        // A tab held open behind an "Undo" toast has left the tree but its
        // session must survive so undo can reattach it; its teardown runs
        // later when the toast resolves.
        if (isPendingClose(id) || takeMoving(id)) continue;
        dropTerminalSession(id);
      }
    }
    interactiveKeysRef.current = next;
  }, [tree]);

  // A shell's running command names its tab here too, so phones and paired
  // Macs read the same name as the strip. Only the labels are selected, so a
  // command that leaves its tab's name alone doesn't re-render the view.
  useEffect(listenForTerminalCommands, []);
  const terminalTabs = useMemo(() => (tree ? collectTerminals(tree).filter(isTerminalTab) : []), [tree]);
  const stripLabels = useTerminalCommands(
    useShallow((s) => terminalTabs.map((t) => terminalStripLabel(t, s.byId[t.id]))),
  );

  // Project-wide terminal list ({id,label}) for the composer's "@" mention. The
  // tree gets a fresh reference every drag frame, which would churn each
  // composer's mention memos, so reuse the prior array while the id/label set is
  // unchanged. Non-PTY tabs (browser, review) have no xterm session, so they're
  // left out. The same list is the remote push (see RemoteTab). Identity-stabilized
  // (the tree gets a fresh reference each drag frame) so consumers/effects don't
  // churn.
  const allTerminalsRef = useRef<RemoteTab[]>([]);
  const claudeSwitches = useClaudeSwitches((s) => s.switches);
  const forks = useMemo(() => forkNumbers(terminalTabs), [terminalTabs]);
  const allTerminals = useMemo(() => {
    const next = terminalTabs.map((t, i) =>
      remoteTabOf(t, {
        localSessions,
        sessionsReachable,
        label: stripLabels[i],
        move: t.historyKey ? claudeSwitches[t.historyKey] : undefined,
        tabs: terminalTabs,
        fork: forks[t.id],
      }),
    );
    if (sameRemoteTabs(allTerminalsRef.current, next)) return allTerminalsRef.current;
    allTerminalsRef.current = next;
    return next;
  }, [terminalTabs, forks, localSessions, sessionsReachable, stripLabels, claudeSwitches]);

  // Mirror the live id -> {label, cli} mapping to the remote server so paired
  // phones show the same terminal names and offer the same slash commands. It is
  // also the tab list paired Macs follow, so it waits for restore — an empty tree
  // before that would read there as every tab closed — and the main window alone
  // reports it.
  useEffect(() => {
    if (IS_MIRROR_WINDOW) return;
    void restoreSettled.current.then(() =>
      RemoteSetTerminalLabels(projectName, allTerminalsRef.current),
    );
  }, [projectName, allTerminals]);

  // Same names, in-process: the sidebar lists agents from every open project
  // and has no tree of its own to read a tab's title from.
  useEffect(() => {
    const titles: Record<string, string> = {};
    const forks: Record<string, number> = {};
    for (const t of allTerminals) {
      titles[t.id] = t.label;
      if (t.fork) forks[t.id] = t.fork;
    }
    useTerminalTitles.getState().setProjectTitles(projectName, titles);
    // A project still restoring its tabs shows none for a moment.
    if (allTerminals.length > 0) useTabForks.getState().setProjectForks(projectName, forks);
  }, [projectName, allTerminals]);

  useEffect(
    () => () => useTerminalTitles.getState().clearProject(projectName),
    [projectName],
  );

  // Offer these tabs as targets for a prompt composed somewhere else. A composer
  // reaches its own terminal through this view's handle map, which no other
  // project's view can see — so each one publishes its tabs and its submit, and a
  // cross-project send goes through the owning view rather than around it.
  useEffect(() => {
    useTerminalTargets.getState().setProjectTargets(
      projectName,
      allTerminals.map((t, i) => ({
        id: t.id,
        label: t.label,
        emoji: t.emoji,
        color: terminalTabs[i]?.color,
        historyKey: t.historyKey,
        agent: t.cli,
        pinned: t.pinned,
        ended: terminalTabs[i]?.agentEnded === true,
        memory: terminalTabs[i]?.memory?.session,
        reports: terminalTabs[i]?.agentReports === true,
        chat: tabChatOf(terminalTabs[i], projectName, sessionsReachable),
      })),
    );
  }, [projectName, allTerminals, terminalTabs, sessionsReachable]);

  useEffect(() => {
    if (IS_MIRROR_WINDOW) return;
    for (const t of allTerminals) tellPhoneOfDraft(t.id, t.historyKey);
  }, [allTerminals]);

  // Withdrawing the list is its own effect, so a change to what the submit below
  // closes over can never take the project out of every picker as a side effect.
  useEffect(
    () => () => useTerminalTargets.getState().clearProject(projectName),
    [projectName],
  );

  // This view unmounts for two very different reasons on a peer-hosted project:
  // the user (or the host) really closed it, or the peer link dropped and took
  // the project out of the sidebar until it's back. In the second case the
  // terminals are still alive on the other machine and their streams resume by
  // offset on reconnect, so the emulators are handed to the retention policy
  // instead of being torn down — resuming into a screen that no longer exists is
  // what leaves a full-screen agent painting at the wrong coordinates. A mirror
  // window renders the owner's snapshot and never subscribes, so it disposes as
  // before.
  //
  // Which reason this is can't be known from here: a drop reaches the retention
  // policy only in a later effect, after this cleanup has already run. So every
  // peer terminal is offered, and the policy decides how long to hold it (see
  // retainedSessions).
  useEffect(() => {
    return () => {
      for (const id of interactiveKeysRef.current) {
        if (!IS_MIRROR_WINDOW && retainPeerSession(id, () => dropTerminalSession(id))) {
          continue;
        }
        dropTerminalSession(id);
      }
      interactiveKeysRef.current.clear();
    };
  }, []);

  const registerTerminalHandle = useCallback((terminalId: string, handle: InteractivePaneHandle | null) => {
    if (handle) terminalHandles.current.set(terminalId, handle);
    else terminalHandles.current.delete(terminalId);
  }, []);

  const registerServiceHandle = useCallback((serviceName: string, handle: PaneHandle | null) => {
    if (handle) serviceHandles.current.set(serviceName, handle);
    else serviceHandles.current.delete(serviceName);
  }, []);

  const handleClearStatus = useCallback(
    (terminalId: string, kind: StatusKind) => void clearSeenStatus(projectName, terminalId, kind),
    [projectName],
  );

  const resolveActiveHandle = useCallback(
    (paneId: string): InteractivePaneHandle | PaneHandle | null => {
      const pane = getPane(paneId);
      if (!pane) return null;
      if (pane.activeServiceName) {
        return serviceHandles.current.get(pane.activeServiceName) ?? null;
      }
      const active = pane.tabs[pane.activeTabIdx];
      return active ? terminalHandles.current.get(active.id) ?? null : null;
    },
    [getPane],
  );

  const openPageBeside = useCallback(
    (url: string, paneId: string) => void openBrowserTab(url, undefined, paneId, true),
    [openBrowserTab],
  );

  const paneFind = usePaneFind({
    columnsOf: useCallback(
      (paneId: string) => {
        if (getPane(paneId)?.activeServiceName === ALL_SERVICES) {
          return stableServices.flatMap((s) => serviceHandles.current.get(s.name) ?? []);
        }
        const handle = resolveActiveHandle(paneId);
        return handle ? [handle] : [];
      },
      [getPane, resolveActiveHandle, stableServices],
    ),
    viewOf: useCallback(
      (paneId: string) => {
        const pane = getPane(paneId);
        return pane?.activeServiceName ?? pane?.tabs[pane.activeTabIdx]?.id ?? "";
      },
      [getPane],
    ),
  });
  const { paneId: searchPaneId, close: closeSearch } = paneFind;
  useEffect(() => {
    if (searchPaneId && !getPane(searchPaneId)) closeSearch();
  }, [tree, searchPaneId, getPane, closeSearch]);

  const handleToggleFullscreen = useCallback((paneId: string) => {
    setFullscreenPaneId((current) => (current === paneId ? null : paneId));
  }, []);

  // Focus a pane's utility tab of `kind`, or add one, so the dropdown never
  // spawns duplicates (the ⌘⇧ toggles add the close half).
  const focusOrAddUtility = useCallback(
    (paneId: string, kind: UtilityTabKind, add: (paneId: string) => void) => {
      const pane = getPane(paneId);
      if (!pane) {
        // Closing the last tab removes the last pane; the tab opens a new root pane.
        if (!tree) add(paneId);
        return;
      }
      const idx = pane.tabs.findIndex((t) => t.kind === kind);
      if (idx < 0) add(paneId);
      else focusTerminal(paneId, idx);
    },
    [getPane, focusTerminal, tree],
  );
  const openMemoryInPane = useCallback(
    (paneId: string) => focusOrAddUtility(paneId, "memory", addMemoryToPane),
    [focusOrAddUtility, addMemoryToPane],
  );
  const openToolkitInPane = useCallback(
    (paneId: string) => focusOrAddUtility(paneId, "toolkit", addToolkitToPane),
    [focusOrAddUtility, addToolkitToPane],
  );
  const openFilesInPane = useCallback(
    (paneId: string) => focusOrAddUtility(paneId, "files", addFilesToPane),
    [focusOrAddUtility, addFilesToPane],
  );
  const openAutomationsInPane = useCallback(
    (paneId: string) => focusOrAddUtility(paneId, "automations", addAutomationsToPane),
    [focusOrAddUtility, addAutomationsToPane],
  );
  const openCommandsInPane = useCallback(
    (paneId: string) => focusOrAddUtility(paneId, "commands", addCommandsToPane),
    [focusOrAddUtility, addCommandsToPane],
  );
  const openTodosInPane = useCallback(
    (paneId: string) => focusOrAddUtility(paneId, "todos", addTodosToPane),
    [focusOrAddUtility, addTodosToPane],
  );
  const openNotesInPane = useCallback(
    (paneId: string) => focusOrAddUtility(paneId, "notes", addNotesToPane),
    [focusOrAddUtility, addNotesToPane],
  );
  const openPullsInPane = useCallback(
    (paneId: string) => focusOrAddUtility(paneId, "pulls", addPullsToPane),
    [focusOrAddUtility, addPullsToPane],
  );
  // The Files tab has two views; ⌘⇧E asks for the tree and ⌘⇧R for the changes.
  const showFilesView = useCallback(
    (paneId: string, view: FilesView) => {
      openFilesInPane(paneId);
      useFilesFocus.getState().request(paneId, { kind: view });
    },
    [openFilesInPane],
  );
  const reviewChangesInPane = useCallback((paneId: string) => showFilesView(paneId, "changes"), [showFilesView]);
  const showFilesInPane = useCallback((paneId: string) => showFilesView(paneId, "files"), [showFilesView]);

  // Sidebar menu entry: focus the memory tab wherever it lives in the layout,
  // or add one to the focused pane.
  const openMemory = useCallback(() => {
    for (const pane of tree ? collectPanes(tree) : []) {
      const memoryIdx = pane.tabs.findIndex((t) => t.kind === "memory");
      if (memoryIdx >= 0) {
        focusTerminal(pane.id, memoryIdx);
        return;
      }
    }
    addMemoryToPane();
  }, [tree, focusTerminal, addMemoryToPane]);

  // Composer memory list: land on the session itself, not the tab's list.
  const openMemorySession = useCallback(
    (sessionId: string) => {
      setMemoryTarget((prev) => ({ name: sessionId, seq: (prev?.seq ?? 0) + 1 }));
      openMemory();
    },
    [openMemory],
  );

  // Open memory, from an automation's page.
  const memoryRequest = useMemoryOpen((s) => (s.open?.project === projectName ? s.open : null));
  useEffect(() => {
    if (!memoryRequest || !onScreen) return;
    useMemoryOpen.getState().clearOpen();
    openMemorySession(memoryRequest.session);
  }, [memoryRequest, onScreen, openMemorySession]);

  // Manage skills in the `/` menu, Save as skill, or the palette: bring up this
  // project's Commands tab wherever it is, else add one to the focused pane.
  // A project with no tabs shows its launchpad over this view; the tab added
  // here takes its place.
  const commandsRequest = useCommandsOpen((s) => (s.open?.project === projectName ? s.open.seq : null));
  useEffect(() => {
    if (commandsRequest === null || !onScreen) return;
    useCommandsOpen.getState().clearOpen();
    void openCommandsTab();
  }, [commandsRequest, onScreen, openCommandsTab]);

  // Open in Agent setup, from the Skills tab.
  const toolkitRequest = useToolkitOpen((s) => (s.open?.project === projectName ? s.open.seq : null));
  useEffect(() => {
    if (toolkitRequest === null || !visible) return;
    useToolkitOpen.getState().clearOpen();
    void openToolkitTab();
  }, [toolkitRequest, visible, openToolkitTab]);

  // A project's to-do count in the sidebar, clicked.
  const todosRequest = useTodosOpen((s) => (s.open?.project === projectName ? s.open.seq : null));
  useEffect(() => {
    if (todosRequest === null || !visible) return;
    useTodosOpen.getState().clearOpen();
    void openTodosTab();
  }, [todosRequest, visible, openTodosTab]);

  // The layout restore is async, so a request that lands on a freshly mounted
  // view waits for a tree to search before it resolves (or is dropped).
  const focusTerminalById = useCallback((id: string) => setFocusRequest(id), []);

  // What the resume picker checks before relaunching: a conversation already on
  // screen is a tab to focus, not a second agent to point at the same transcript.
  const liveAgentSessions = useCallback(() => {
    const live = new Map<string, string>();
    for (const tab of tree ? collectTerminals(tree) : []) {
      const session = resumableSessionOf(tab);
      if (session && !live.has(session.sessionId)) live.set(session.sessionId, tab.id);
    }
    return live;
  }, [tree]);

  const recentChats = useRecentChats({ liveAgentSessions, focusTerminalById, resumeFromHistory });

  const forkMarks = useCallback(
    (tab: TerminalInstance) => forkMarksOf(tab, tree ? collectTerminals(tree) : []),
    [tree],
  );

  // A conversation a search across the project's chats found: its tab when it's
  // on screen, else resumed in a new one, which opens on the words it was found by.
  const openChat = useCallback(
    (session: AgentSessionSummary, query: string, item?: string) => {
      findIntents.set(session.sessionId, { query, item });
      const open = liveAgentSessions().get(session.sessionId);
      if (open) return focusTerminalById(open);
      const title = cleanPrompt(session.title) || cleanPrompt(session.preview) || undefined;
      void resumeFromHistory({
        label: providerMeta(session.provider).short,
        sessionTitle: title,
        resumeCmd: resumeCmdFor(session),
        closedAt: session.updatedAt,
      });
    },
    [liveAgentSessions, focusTerminalById, resumeFromHistory],
  );

  // A connected computer's tabs come with its listing: with none here yet, one of
  // them may still hold the chat.
  const openChatAt = useChatRequest(restoring !== null || (!tree && isPeerName(projectName)), openChat);

  useEffect(() => {
    if (!focusRequest || !tree) return;
    setFocusRequest(null);
    const at = findTerminalLocation(tree, focusRequest);
    if (!at) return;
    // A fullscreened pane covers the whole layout, so focusing a tab in any
    // other pane would change nothing on screen.
    setFullscreenPaneId((current) => (current === at.paneId ? current : null));
    focusTerminal(at.paneId, at.tabIdx);
  }, [focusRequest, tree, focusTerminal]);

  // Waits for the restored tree, like a focus request, before reading the tab.
  useEffect(() => {
    if (!answerRequest || !tree) return;
    setAnswerRequest(null);
    const tab = collectTerminals(tree).find((t) => t.id === answerRequest.id);
    const session = tab ? agentSessionOf(tab) : null;
    if (answerRequest.read) {
      void readLastAnswer(session, { projectName, terminalId: answerRequest.id, label: tab?.label ?? "" });
      return;
    }
    void copyLastAnswer(projectName, session).then(
      (ok) => ok && toast.success("Copied the last answer"),
    );
  }, [answerRequest, tree, projectName]);

  // A request without a pane goes to the one whose header lists the services.
  useEffect(() => {
    if (!serviceFocusRequest || !tree) return;
    setServiceFocusRequest(null);
    const { name } = serviceFocusRequest;
    const paneId = serviceFocusRequest.paneId || servicesPaneId(tree);
    if (getPane(paneId)) focusService(paneId, name);
  }, [serviceFocusRequest, tree, getPane, focusService]);

  // ⌘⇧R / ⌘⇧M open the tab, then put the pane back the way it was: the second
  // press closes it and re-focuses whatever the first press was fired from.
  // The shortcuts act on the focused pane; a pane header's button names its own.
  const toggleUtilityTab = useCallback(
    (
      tabKind: UtilityTabKind,
      openInPane: (paneId: string) => void,
      paneId?: string,
      showsView?: (tab: TerminalInstance) => boolean,
    ) => {
      const pane = paneId ? getPane(paneId) : getFocusedPane();
      if (!pane) {
        if (!paneId && !tree) openInPane(nextId("pane"));
        return;
      }
      const key = `${pane.id}:${tabKind}`;
      const resolved = resolveUtilityTabAction(
        pane,
        tabKind,
        utilityReturns.current.get(key) ?? null,
        stableServices.map((s) => s.name),
        showsView,
      );
      if (resolved.action === "open") {
        if (resolved.remember) utilityReturns.current.set(key, resolved.remember);
        else utilityReturns.current.delete(key);
        openInPane(pane.id);
        return;
      }
      utilityReturns.current.delete(key);
      closeTerminal(pane.id, resolved.tabIdx);
      // Both writes land in one render, and the close renumbers the tabs, so the
      // return focus has to be requested rather than applied inline.
      if (resolved.back?.kind === "tab") setFocusRequest(resolved.back.id);
      else if (resolved.back) setServiceFocusRequest({ paneId: pane.id, name: resolved.back.name });
    },
    [getPane, getFocusedPane, stableServices, closeTerminal, tree],
  );

  // A Files toggle closes the tab only from the view it names; from the other
  // view it switches.
  const toggleFilesView = useCallback(
    (view: FilesView, paneId?: string) => {
      const onView = (tab: TerminalInstance) => (useFilesView.getState().views[tab.id] ?? "files") === view;
      toggleUtilityTab("files", (id) => showFilesView(id, view), paneId, onView);
    },
    [toggleUtilityTab, showFilesView],
  );

  // The pane header's toolbar buttons: the same toggles as the shortcuts, for
  // that pane.
  const toggleUtilityInPane = useCallback(
    (paneId: string, kind: UtilityTabKind) => {
      if (kind === "files") return toggleFilesView("files", paneId);
      const open = {
        memory: openMemoryInPane,
        toolkit: openToolkitInPane,
        automations: openAutomationsInPane,
        commands: openCommandsInPane,
        todos: openTodosInPane,
        notes: openNotesInPane,
        pulls: openPullsInPane,
      }[kind];
      toggleUtilityTab(kind, open, paneId);
    },
    [toggleUtilityTab, toggleFilesView, openMemoryInPane, openToolkitInPane, openAutomationsInPane, openCommandsInPane, openTodosInPane, openNotesInPane, openPullsInPane],
  );

  useKeyboardShortcut(
    [
      { key: "=", meta: true },
      { key: "+", meta: true },
      { key: "-", meta: true },
      { key: "0", meta: true, shift: false, alt: false },
      { key: "w", meta: true },
      { key: "d", meta: true, shift: false, whileTyping: false },
      { key: "d", meta: true, shift: true, whileTyping: false },
      { key: "f", meta: true, shift: false, whileTyping: false },
      { key: "f", meta: true, shift: true },
      { key: "i", meta: true },
      { key: "r", meta: true, shift: true },
      { key: "m", meta: true, shift: true },
      { key: "n", meta: true, shift: true },
      { key: "k", meta: true, shift: true },
      { key: "e", meta: true, shift: true },
      { key: "j", meta: true, shift: true },
      { key: "o", meta: true, shift: true },
      { key: "p", meta: true, shift: false, alt: false },
      AGENT_TAB_VIEW_CHORD,
      { key: "Escape", preventDefault: false },
    ],
    (event, matched) => {
      // ⌘W behind the file viewer must not close the agent's tab.
      if (blockingDialogOpen()) return;
      const zoom = ZOOM_KEYS[matched.key];
      if (zoom) {
        if (!pressInBrowser(getFocusedPane(), zoom.key)) void stepTerminalFontSize(zoom.step);
        return;
      }
      if (matched.key === "r") return toggleFilesView("changes");
      if (matched.key === "m") return toggleUtilityTab("memory", openMemoryInPane);
      if (matched.key === "n") {
        if (duplicateProject) toggleUtilityTab("notes", openNotesInPane);
        return;
      }
      if (matched.key === "k") return toggleUtilityTab("toolkit", openToolkitInPane);
      if (matched.key === "e") return toggleFilesView("files");
      if (matched.key === "o") return toggleUtilityTab("commands", openCommandsInPane);
      if (matched.key === "j") {
        if (hasAutomations) toggleUtilityTab("automations", openAutomationsInPane);
        return;
      }
      if (matched.key === "p" || (matched.key === "f" && matched.shift)) {
        // Go to file and search in files: never a toggle — a second press just
        // lands in the field again.
        const paneId = getFocusedPane()?.id ?? (tree ? null : nextId("pane"));
        if (!paneId) return;
        openFilesInPane(paneId);
        useFilesFocus.getState().request(paneId, { kind: matched.key === "p" ? "filter" : "search" });
        return;
      }
      if (matched.key === "i") {
        if (focusedComposerTerminalId) useComposerStore.getState().toggle();
        return;
      }
      if (matched.key === "y") {
        if (conversationSessionOf(activeTab, projectName, sessionsReachable)) toggleAgentTabView();
        return;
      }
      if (matched.key === "w") {
        const pane = getFocusedPane();
        if (!pane || pane.tabs.length === 0 || pane.activeServiceName) return;
        if (isTabPinned(pane, pane.activeTabIdx)) {
          notePinnedTab(pane.tabs[pane.activeTabIdx], unpinAndClose);
          return;
        }
        closeTerminal(pane.id, pane.activeTabIdx);
        return;
      }
      if (matched.key === "d") {
        const pane = getFocusedPane();
        if (!pane) return;
        splitPane(pane.id, matched.shift ? "col" : "row");
        return;
      }
      if (matched.key === "f") {
        const pane = getFocusedPane();
        if (pressInBrowser(pane, "find")) return;
        // The notes have a search of their own.
        if (!pane || (!pane.activeServiceName && pane.tabs[pane.activeTabIdx]?.kind === "notes")) return;
        paneFind.open(pane.id);
        return;
      }
      if (matched.key === "Escape" && fullscreenPaneId) {
        event.preventDefault();
        setFullscreenPaneId(null);
      }
    },
    onScreen && keysActive,
  );

  usePaneNavKeys({
    enabled: visible && keysActive,
    tree,
    maximized: fullscreenPaneId !== null,
    services: stableServices,
    getFocusedPane,
    focusAdjacentPaneItem,
    focusPane,
    focusPaneContent: (paneId) => {
      const handle = resolveActiveHandle(paneId);
      handle?.focus();
      return handle !== null;
    },
  });

  const focusedPane = getFocusedPane();
  // The focused pane's active tab (or null for a service log / empty pane). TTS
  // and the composer both derive from this single resolution.
  const activeTab = useMemo(() => {
    if (!focusedPane || focusedPane.activeServiceName || focusedPane.tabs.length === 0) return null;
    const idx = Math.min(focusedPane.activeTabIdx, focusedPane.tabs.length - 1);
    return focusedPane.tabs[idx] ?? null;
  }, [focusedPane]);

  const activeTerminalId = activeTab?.id ?? null;
  const claudeTabIds = sessionsReachable ? terminalTabs.filter(isClaudeTab).map((t) => t.id) : [];
  usePublishProjectClaudeTabs(projectName, {
    ids: claudeTabIds,
    selected: activeTab && claudeTabIds.includes(activeTab.id) ? activeTab.id : null,
    working: claudeTabIds.filter((id) => paneStatus?.running.has(id)),
    waiting: claudeTabIds.filter((id) => paneStatus?.waiting.has(id)),
  });
  useClaudeTabMoveRequests(projectName, { treeRef, restoreSettled }, switchClaudeAccount);
  const moveToAccount = useAskedAccountSwitch(projectName, switchClaudeAccount);

  useTTSHotkeys(activeTerminalId);

  // Shared open/close flag; each pane renders its own input when this is on.
  const composerOpen = useComposerStore((s) => s.open);

  // Gates the footer toggle and ⌘I on the focused pane's active terminal, so the
  // toggle always shows/hides an input where the user is looking, never a dead
  // toggle. null while that pane shows a browser/review tab, a service log, or
  // has no tabs.
  const focusedComposerTerminalId =
    activeTab && isTerminalTab(activeTab) ? activeTab.id : null;

  useEffect(() => {
    useComposerStore.getState().setActive(projectName, focusedComposerTerminalId);
  }, [projectName, focusedComposerTerminalId]);

  // Which tab the user is looking at, for the sidebar: it marks the agent row
  // whose terminal this is, so a project's list says which of its sessions is
  // the one on screen. Agent toasts skip that tab while it's in view.
  useEffect(() => {
    useTerminalTitles.getState().setProjectFocus(projectName, activeTerminalId, onScreen);
  }, [projectName, activeTerminalId, onScreen]);

  const submitInputToTerminal = useCallback(
    (terminalId: string, input: string | string[], now?: boolean): boolean => {
      const handle = terminalHandles.current.get(terminalId);
      const ok = handle?.submitInput(input, now) ?? false;
      // A live session also returns false transiently while a prior submit is
      // still delivering, so only warn for a genuinely dead/missing session.
      if (!ok && handle && isInteractivePaneSessionDead(terminalId)) {
        toast.error("This terminal has ended. Restart it or close the tab.");
      } else if (!ok && !handle) {
        toast.error("This terminal isn't accepting input right now.");
      }
      // Only a delivered prompt counts here — unlike the seeded path there is no
      // fallback write, so a rejected send never reached the agent.
      if (ok) noteInputSent(terminalId, input);
      return ok;
    },
    [noteInputSent],
  );

  const focusTerminalInput = useCallback((terminalId: string) => {
    terminalHandles.current.get(terminalId)?.focus();
  }, []);

  // Deliver a prompt composed in another project's composer. Same robust path a
  // manual send takes, minus the toast: the sending composer names the tab it
  // picked, so a failure is reported there rather than twice.
  const submitPromptFromElsewhere = useCallback(
    (terminalId: string, input: string | string[], now?: boolean): boolean | undefined => {
      const handle = terminalHandles.current.get(terminalId);
      if (!handle) return undefined;
      const ok = handle.submitInput(input, now);
      if (ok) noteInputSent(terminalId, input);
      return ok;
    },
    [noteInputSent],
  );

  // Declared here, below the submit it publishes: the effect's dependency list is
  // read during render, so it can't sit next to the target list above.
  useEffect(() => {
    registerProjectSubmit(projectName, submitPromptFromElsewhere);
    return () => registerProjectSubmit(projectName, null);
  }, [projectName, submitPromptFromElsewhere]);

  useEffect(() => {
    registerProjectRestart(projectName, restartAgent);
    return () => registerProjectRestart(projectName, null);
  }, [projectName, restartAgent]);

  // Not a toggle: the tab of a service whose command has ended stays open, and
  // toggling that service would run it again.
  const stopServiceIn = useAppStore((s) => s.stopService);
  const stopService = useCallback(
    (serviceName: string) => {
      void stopServiceIn(projectName, serviceName);
    },
    [stopServiceIn, projectName],
  );
  const restartServiceIn = useAppStore((s) => s.restartService);
  const restartService = useCallback(
    (serviceName: string) => {
      void restartServiceIn(projectName, serviceName);
    },
    [restartServiceIn, projectName],
  );
  const onEditServiceRef = useRef(onEditService);
  onEditServiceRef.current = onEditService;
  const editService = useCallback((serviceName: string) => onEditServiceRef.current?.(serviceName), []);

  // "Run in duplicates" from a composer's split button: the current prompt (with
  // its agent command) opens the seeded Duplicate dialog, where the user picks
  // how many copies to spin up. On confirm the current project runs the prompt
  // as copy #1 (`runHere`) alongside those copies, all in parallel.
  const groups = useAppStore((s) => s.groups);
  const folderNames = useMemo(() => groups.map((g) => g.name), [groups]);
  const [duplicateSeed, setDuplicateSeed] = useState<DuplicatePromptSeed | null>(null);
  // Runs the seeded prompt in the originating terminal (copy #1) — set on
  // trigger, fired on confirm, dropped on cancel so nothing runs if dismissed.
  const duplicateRunHere = useRef<RunPromptHere | null>(null);
  // Bumped on every trigger so the (non-blocking) dialog remounts and re-seeds
  // even when it's already open — e.g. run-in-duplicates fired from a second
  // pane's composer while the first one's dialog is still up.
  const [duplicateNonce, setDuplicateNonce] = useState(0);
  const runInDuplicates = useCallback((seed: DuplicatePromptSeed, runHere: RunPromptHere) => {
    setDuplicateSeed(seed);
    duplicateRunHere.current = runHere;
    setDuplicateNonce((n) => n + 1);
  }, []);

  const canForkIntoCopy = sessionsReachable;
  const [forkCopyRequest, setForkCopyRequest] = useState<{
    paneId: string;
    termId: string;
    label: string;
    at?: string;
  } | null>(null);
  const requestForkIntoCopy = useCallback(
    (paneId: string, termId: string, label: string, at?: string) =>
      setForkCopyRequest({ paneId, termId, label, at }),
    [],
  );

  // Final wiring for the generator run-flow. Once the freshly created project
  // is the active one this view is showing, open a terminal that launches the
  // configured agent CLI with the init prompt as a command-line argument
  // (e.g. `claude '<prompt>'`). We deliberately do NOT type the prompt into the
  // agent's TUI after launch: agents like claude boot through several async
  // phases (MCP load, auth checks) whose pauses fool idle-based injection into
  // firing mid-boot, landing the prompt in the wrong place and never submitting
  // it. Passing it as a launch arg sidesteps the timing entirely.
  const pendingGeneratorRun = useAppStore((s) => s.pendingGeneratorRun);
  const clearPendingGeneratorRun = useAppStore((s) => s.clearPendingGeneratorRun);
  const selectedProject = useAppStore((s) => s.selected);
  const defaultAiCli = useSettingsStore((s) => s.aiCli) || "claude";
  // Fire once per mount. Clearing the store isn't enough on its own: under
  // StrictMode the effect is double-invoked synchronously and both runs close
  // over the same non-null pendingGeneratorRun, so without this guard the agent
  // terminal spawns twice in dev. A new run always targets a new project, hence
  // a fresh TerminalView mount and a fresh ref.
  const generatorRunConsumedRef = useRef(false);

  useEffect(() => {
    if (
      !pendingGeneratorRun ||
      pendingGeneratorRun.projectName !== projectName ||
      selectedProject !== projectName
    ) {
      return;
    }
    if (generatorRunConsumedRef.current) return;
    generatorRunConsumedRef.current = true;
    const { spec } = pendingGeneratorRun;
    clearPendingGeneratorRun();
    const { label, cmd } = buildGeneratorRunCommand(spec, defaultAiCli);
    if (cmd) void createTerminalWithCmd(label, cmd);
  }, [
    pendingGeneratorRun,
    selectedProject,
    projectName,
    defaultAiCli,
    createTerminalWithCmd,
    clearPendingGeneratorRun,
  ]);

  const sendCommandToActive = useCallback(
    (cmd: string): boolean => {
      if (!focusedComposerTerminalId) {
        toast.error("Open a terminal first to run this command.");
        return false;
      }
      return submitInputToTerminal(focusedComposerTerminalId, cmd);
    },
    [focusedComposerTerminalId, submitInputToTerminal],
  );

  useTakeIns(projectName, takeInTerminal);

  useImperativeHandle(
    ref,
    () => ({
      createTerminal,
      openNewTab: newTab.openNewTab,
      openAgent,
      openLayout: paneLayouts.open,
      runCommand,
      createTerminalWithCmd,
      adoptTerminal,
      resumeFromHistory,
      continueChat,
      sendCommandToActive,
      remoteCloseTerminal,
      remoteForkTerminal,
      remoteForkIntoCopy,
      remoteContinueInAgent,
      remoteContinueOn,
      remoteCloseOthers,
      closeIdleTabs,
      remoteCloseWhenDone,
      remoteCloseOthersWhenDone,
      remoteKeepOpen,
      removeAdoptedTerminal,
      moveTerminalOut,
      remoteRenameTerminal,
      remoteRestoreTitle,
      remoteTogglePin,
      remoteReorderTerminals,
      remoteRestartTerminal: restartTerminal,
      remoteSwitchClaudeAccount: switchClaudeAccount,
      focusTerminalById,
      copyLastAnswer: (id) => setAnswerRequest({ id, read: false }),
      readLastAnswer: (id) => setAnswerRequest({ id, read: true }),
      liveAgentSessions,
      openMemory,
      openNotesTab,
      openPullsTab,
      openFilesTab,
      openAutomationsTab,
      openBrowserAt: openBrowserTab,
      openAppTab,
      showService: (name: string) => setServiceFocusRequest({ paneId: "", name }),
      openChatAt,
    }),
    [
      createTerminal,
      newTab.openNewTab,
      openAgent,
      paneLayouts.open,
      runCommand,
      createTerminalWithCmd,
      adoptTerminal,
      resumeFromHistory,
      continueChat,
      sendCommandToActive,
      remoteCloseTerminal,
      remoteForkTerminal,
      remoteForkIntoCopy,
      remoteContinueInAgent,
      remoteContinueOn,
      remoteCloseOthers,
      closeIdleTabs,
      remoteCloseWhenDone,
      remoteCloseOthersWhenDone,
      remoteKeepOpen,
      removeAdoptedTerminal,
      moveTerminalOut,
      remoteRenameTerminal,
      remoteRestoreTitle,
      remoteTogglePin,
      remoteReorderTerminals,
      restartTerminal,
      switchClaudeAccount,
      focusTerminalById,
      liveAgentSessions,
      openMemory,
      openNotesTab,
      openPullsTab,
      openFilesTab,
      openAutomationsTab,
      openBrowserTab,
      openAppTab,
      openChatAt,
    ],
  );

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-hidden border-t border-[var(--border)] bg-[var(--terminal-bg)]"
      style={containerStyle}
      data-code-scheme={codeScheme}
    >
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
      {tree ? (
        <TerminalTabDnd
          tree={tree}
          onReorder={reorderTerminals}
          onMove={moveTerminal}
          onMoveToNewPane={moveTerminalToNewPane}
          onDropToMiniView={
            MINI_VIEWS_HERE
              ? (termId, label, agent) => keepMiniView({ termId, project: projectName, label, agent })
              : undefined
          }
        >
          <PaneLayout
            node={tree}
            projectName={projectName}
            projectLabel={projectLabel}
            visible={visible}
            // A side-by-side column the user isn't in has no focused pane, so
            // its pane-level keys, badges and inputs stay with the focused one.
            focusedPaneId={keysActive ? focusedPaneId : null}
            fullscreenPaneId={fullscreenPaneId}
            searchPaneId={searchPaneId}
            searchRequest={paneFind.request}
            filterMode={paneFind.filterMode}
            matchCount={paneFind.matchCount}
            canClose={tree.kind === "split"}
            fontSize={fontSize}
            composerOpen={composerOpen}
            themeOverride={xtermTheme}
            services={serviceTabInfos}
            allTerminals={allTerminals}
            interactiveCwd={projectRoot}
            paneStatus={paneStatus}
            onFocusPane={focusPane}
            onFocusTab={focusTerminal}
            onFocusService={focusService}
            onStopService={stopService}
            onRestartService={restartService}
            onEditService={onEditService ? editService : undefined}
            onAddTerminal={addTerminalToPane}
            newTabProject={newTabProject}
            onLaunchAgent={launchAgentInPane}
            onRunCommand={runCommandInPane}
            onRunAction={runActionInPane}
            newTabPaneId={newTab.newTabPaneId}
            onNewTabHandled={newTab.clearPaneRequest}
            onAddBrowser={addBrowserToPane}
            onOpenPage={BROWSER_IN_APP ? openPageBeside : undefined}
            onReviewChanges={reviewChangesInPane}
            onAddToolkit={openToolkitInPane}
            onAddAutomations={hasAutomations ? openAutomationsInPane : undefined}
            onAddCommands={openCommandsInPane}
            onAddTodos={openTodosInPane}
            onAddNotes={duplicateProject ? openNotesInPane : undefined}
            onAddPulls={duplicateProject ? openPullsInPane : undefined}
            onReadPull={openPullTab}
            onAddFiles={showFilesInPane}
            onResumeSession={onResumeSession}
            onOpenChat={sessionsReachable ? openChat : undefined}
            forkMarksOf={forkMarks}
            recentChats={recentChats}
            onCloseTerminal={closeTerminal}
            onCloseOtherTerminals={closeOtherTerminals}
            onKeepOpen={keepOpen}
            onRestartTerminal={restartTerminal}
            onForkTerminal={forkTerminal}
            canForkIntoCopy={canForkIntoCopy}
            onForkTerminalIntoCopy={requestForkIntoCopy}
            onSwitchClaudeAccount={sessionsReachable ? moveToAccount : undefined}
            onContinueSessionOn={sessionsReachable ? continueSessionOn : undefined}
            onContinueInAgent={sessionsReachable ? continueInAgent : undefined}
            onRenameTerminal={renameTerminal}
            onRestoreSessionTitle={restoreSessionTitle}
            onTogglePinTab={toggleTabPinned}
            onSplit={splitPane}
            onMoveToNewPane={moveTerminalToNewPane}
            layouts={paneLayouts}
            onClosePane={closePane}
            onToggleUtility={toggleUtilityInPane}
            onToggleFullscreen={handleToggleFullscreen}
            onRegisterTerminalHandle={registerTerminalHandle}
            onRegisterServiceHandle={registerServiceHandle}
            onClearStatus={handleClearStatus}
            onSubmitInput={submitInputToTerminal}
            onFocusTerminalInput={focusTerminalInput}
            onRunInDuplicates={runInDuplicates}
            onOpenMemorySession={openMemorySession}
            onDetachMemory={detachTerminalMemory}
            memoryTarget={memoryTarget}
            agentSessionsReadable={sessionsReachable}
            onRatioChange={setRatio}
            onEvenOut={evenOut}
            onFindInPane={paneFind.find}
            onWatchFindInPane={paneFind.watch}
            onFilterInPane={paneFind.filter}
            onToggleFilterMode={paneFind.toggleFilterMode}
            onCloseSearch={closeSearch}
          />
        </TerminalTabDnd>
      ) : restoring ? (
        <RestoringPane
          projectName={projectName}
          restoring={restoring}
          add={{
            project: newTabProject,
            onAddTerminal: (shell) => void createTerminal(false, shell),
            onRunCommand: runCommand,
            onOpenAgent: openAgent,
            onRunAction,
            onResumeSession,
            recent: recentChats,
            openRequested: newTab.emptyAsked,
            onOpenRequestHandled: newTab.clearEmptyRequest,
          }}
        />
      ) : (
        <div className="terminal-surface flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-[var(--text-muted)]">
          <TerminalIcon />
          <p className="text-xs">No terminals yet</p>
          <NewTerminalButton
            project={newTabProject}
            onNewTerminal={(shell) => void createTerminal(false, shell)}
            onRunCommand={runCommand}
            onOpenAgent={openAgent}
            onRunAction={onRunAction}
            onResumeSession={onResumeSession}
            recent={recentChats}
            openRequested={newTab.emptyAsked}
            onOpenRequestHandled={newTab.clearEmptyRequest}
            className="flex items-center gap-2 rounded-lg bg-[var(--text-primary)] px-4 py-2 text-xs font-medium text-[var(--bg-primary)] transition-all hover:opacity-85"
          >
            New Terminal
            <kbd className="ml-1 text-[10px] opacity-85">{chordLabel({ key: "t", meta: true })}</kbd>
          </NewTerminalButton>
        </div>
      )}
      <TerminalCommandRuns projectName={projectName} tree={tree} onRunInNewTab={runCommandInPane} />
      </div>
      <ConfirmDialog
        open={forkCopyRequest !== null}
        title="Fork into a copy"
        body={
          <>
            Create a copy of this project and continue the{" "}
            <span className="font-medium text-[var(--text-primary)]">
              {forkCopyRequest?.label}
            </span>{" "}
            conversation there. The original keeps running here.
          </>
        }
        confirmLabel="Create copy"
        onCancel={() => setForkCopyRequest(null)}
        onConfirm={() => {
          const req = forkCopyRequest;
          setForkCopyRequest(null);
          if (req) void forkTerminalIntoCopy(req.paneId, req.termId, req.at);
        }}
      />
      {duplicateSeed !== null && (
        <BulkDuplicateDialog
          key={duplicateNonce}
          open
          project={duplicateProject}
          mode="copy"
          remote={isPeerName(projectName)}
          folderNames={folderNames}
          seed={duplicateSeed}
          onCancel={() => {
            duplicateRunHere.current = null;
            setDuplicateSeed(null);
          }}
          onConfirm={async (count, opts) => {
            // Submit the prompt in the current terminal (copy #1) and wait for it
            // to land before creating the copies — bulkDuplicate switches the
            // selected project to the first copy, which would otherwise unmount
            // this composer mid-send and drop the current run.
            const runHere = duplicateRunHere.current;
            duplicateRunHere.current = null;
            setDuplicateSeed(null);
            if (runHere && opts.prompt) await runHere(opts.prompt);
            // In a mirror window, copy #1 runs in the shared PTY here, but the
            // copies themselves must be created in the main window's store —
            // that's where they mount and auto-run their seeded tasks. Forward
            // the request and raise the main window so the user sees them spawn.
            if (IS_MIRROR_WINDOW) {
              requestRunInDuplicates({ project: projectName, count, opts: opts as unknown as Record<string, unknown> });
              void FocusMainWindow(projectName);
            } else {
              void duplicateBeside(projectName, count, opts);
            }
          }}
        />
      )}
      </div>
  );
}
