import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { toast } from "../notifications/toast";
import { ActionsDnd } from "./ActionsDnd";
import { type ActionGroup, applyMove, groupOf, headerWrapKey, listOf, zoneOfButton } from "./actionsDndLayout";
import { ActionDragOverlay } from "./ActionDragOverlay";
import { ConfigEditor } from "./ConfigEditor";
import { ProjectAIInstructions } from "./ProjectAIInstructions";
import { SitesPage } from "./sites/SitesPage";
import { GalleryPage } from "./gallery/GalleryPage";
import { ProjectGalleryChip } from "./project-detail/ProjectGalleryChip";
import { type TerminalViewHandle } from "./TerminalView";
import { useRemoteTerminalOps } from "../hooks/terminals/useRemoteTerminalOps";
import { ConfigErrorView } from "./project-detail/ConfigErrorView";
import { Controls } from "./project-detail/Controls";
import { ActionWizard } from "./project-detail/ActionWizard";
import { ActionContextMenu } from "./project-detail/ActionContextMenu";
import { ActionRunAfterItems } from "./project-detail/ActionRunAfterItems";
import { canRunAfter } from "../runAfter/options";
import { Header } from "./project-detail/Header";
import { headerSlack } from "./project-detail/headerSlack";
import { HeaderActions } from "./project-detail/HeaderActions";
import { Modals } from "./project-detail/Modals";
import { ProfileContextMenu } from "./project-detail/ProfileContextMenu";
import { ProfileForm } from "./project-detail/ProfileForm";
import { DeleteServiceDialog } from "./project-detail/DeleteServiceDialog";
import { ServiceContextMenu } from "./project-detail/ServiceContextMenu";
import { ServiceForm } from "./project-detail/ServiceForm";
import { ResumeSessionModal } from "./project-detail/ResumeSessionModal";
import { launchRemoteAgent, resumeRemoteSession } from "../remoteAgentTabs";
import { attachTodoTab } from "../todoRun";
import { todoTabRef } from "../todos";
import { RowMenus } from "./project-detail/RowMenus";
import { showMoveTarget, zoneTargetsFor } from "./project-detail/actionMenuZones";
import { TerminalPane } from "./project-detail/TerminalPane";
import { ZoneMenus, type ZoneMenuState } from "./project-detail/ZoneMenus";
import { ConfirmDialog } from "./ui/ConfirmDialog";
import { deleteAction } from "../actionConfig";
import { nextActionPosition } from "../actionsLayoutModel";
import { deleteProfile } from "../profileConfig";
import { removeService } from "../serviceRemoval";
import { createZoneAround } from "../zoneActions";
import { EMPTY_SERVICES } from "./project-detail/constants";
import { useActionsByDisplay } from "../hooks/useActionsByDisplay";
import { useActionsDragging } from "../hooks/useActionsDragging";
import { useDetailView } from "../hooks/useDetailView";
import { useEntityEditor } from "../hooks/useEntityEditor";
import { useKeyboardShortcut } from "../hooks/useKeyboardShortcut";
import { useActionShortcuts } from "../hooks/useActionShortcuts";
import { useOutsideClick } from "../hooks/useOutsideClick";
import { useOverflowWrap } from "../hooks/useOverflowWrap";
import { usePaneStatus } from "../hooks/usePaneStatus";
import { PageRunContext } from "../popup/pageRun";
import { usePageRunner } from "../popup/usePageRunner";
import { useProjectActions } from "../hooks/useProjectActions";
import { useRowMenu } from "../hooks/useRowMenu";
import { useShortcutRun } from "../hooks/useShortcutRun";
import { useTerminalFontSize } from "../hooks/useTerminalFontSize";
import { useTerminalTheme } from "../hooks/useTerminalTheme";
import { getSettings } from "../store/settings";
import { openListKey } from "../store/zoneLayers";
import { placeNewActionLast } from "../store/placeNewAction";
import {
  clearHiddenSessions,
  countPersistedTabs,
  getProjectTerminals,
  hideSession,
  removeHistoryEntry,
  saveProjectTerminals,
  subscribeTerminalsChanged,
  type PersistedHistoryEntry,
} from "../terminals";
import { countPageTabs } from "../pageTabs";
import { type SessionRow } from "../agentSessions";
import { spawnPrompt } from "../spawnPrompt";
import { reportOpenedTab, type OpenedTab } from "../tabClose/openedTab";
import { useAppStore } from "../store/app";
import { CopyClaudeSessionForFork } from "../../bridge/commands";
import { loadLevelMap, levelOf as levelOfMap, type LevelMap } from "../actionLevels";
import { type StructuralOp, structuralSubject } from "../actionsGesture";
import { resolveRunnableAction } from "../actionTree";
import { actionFromConfig } from "../queuedAction";
import { unusedPrompt } from "../unusedPrompt";
import { displayNameForProjectName, findParentProject, projectDisplayName } from "./ProjectNameDisplay";
import {
  type ActionInfo,
  type ActionsLayout,
  type ProfileInfo,
  type ProjectInfo,
  type ServiceInfo,
  type ZoneInfo,
} from "../types";
import { projectStartProfile } from "../projectStartProfile";
import { SyncedBar } from "./SyncedBar";
import { RepoConfigErrorBar } from "./project-detail/RepoConfigErrorBar";
import { HeldCommandsBar } from "./project-detail/HeldCommandsBar";
import { RepoSetupBar } from "./project-detail/RepoSetupBar";
import { NoServicesBar } from "./project-detail/NoServicesBar";
import { placeholderService } from "../placeholderService";
import { StartCheckBar } from "./project-detail/StartCheckBar";
import { CloseColumnButton } from "./project-detail/CloseColumnButton";
import { useFollowState } from "../hooks/useFollowState";
import { peerSlugOf } from "../peer/markers";
import { isWindows } from "../platform";
import { wslDistroOf } from "../wslPath";
import { peerAlias, usePeerState } from "../peer/usePeerState";
import { liveServices } from "../serviceExit";
import { useBrowserRequests } from "../hooks/useBrowserRequests";
import { commandName } from "../tabCommand";
import { useLaunchpadSeed } from "../store/launchpadSeed";
import { usePaletteRequests } from "./palette/usePaletteRequests";

interface ProjectDetailProps {
  project: ProjectInfo;
  visible?: boolean;
  // Owns the keyboard. Side by side keeps several projects visible, but only
  // the one the user is working in answers shortcuts.
  focused?: boolean;
  sidebarCollapsed?: boolean;
  // Set while this project is a side-by-side column; takes it out of the set.
  onCloseColumn?: () => void;
  onStart: (name: string, profile: string) => Promise<void>;
  onToggleService: (name: string, serviceName: string) => Promise<void>;
  onStop: (name: string) => Promise<void>;
  onRefresh: (newName?: string) => void;
}

// A project as a notice names it, read when the notice goes up.
function shownName(name: string): string {
  return displayNameForProjectName(name, useAppStore.getState().projects);
}

export function ProjectDetail({
  project,
  visible = true,
  focused = true,
  sidebarCollapsed = false,
  onCloseColumn,
  onStart,
  onToggleService,
  onStop,
  onRefresh,
}: ProjectDetailProps) {
  const [loading, setLoading] = useState(false);
  // Set only when this project is a folder synced from another Mac; drives the
  // status row above the terminal.
  const { follows } = useFollowState();
  const { state: peerState } = usePeerState();
  const follow = follows.get(project.name);
  // The row a new action starts in; null while the create form is closed.
  // Where the form's new button starts out: "header", "footer" or a zone's list key.
  const [newActionAt, setNewActionAt] = useState<string | null>(null);
  const [editingAction, setEditingAction] = useState<ActionInfo | null>(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [actionMenu, setActionMenu] = useState<{ x: number; y: number; action: ActionInfo } | null>(null);
  const [zoneMenu, setZoneMenu] = useState<ZoneMenuState | null>(null);
  const rowMenu = useRowMenu();
  const [actionToDelete, setActionToDelete] = useState<ActionInfo | null>(null);
  const [deletingAction, setDeletingAction] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<PersistedHistoryEntry[]>(
    () => getProjectTerminals(project.name).history ?? [],
  );
  const [showHistory, setShowHistory] = useState(false);
  const [openSessions, setOpenSessions] = useState<Map<string, string>>(new Map());
  const [hiddenSessions, setHiddenSessions] = useState<ReadonlySet<string>>(
    () => new Set(getProjectTerminals(project.name).hiddenSessions ?? []),
  );
  const profileMenuRef = useOutsideClick<HTMLDivElement>(
    () => setShowProfileMenu(false),
    showProfileMenu,
  );

  const serviceEditor = useEntityEditor<ServiceInfo>({
    projectName: project.name,
    entityLabel: "service",
    deleteFn: removeService,
    onChanged: onRefresh,
  });
  const profileEditor = useEntityEditor<ProfileInfo>({
    projectName: project.name,
    entityLabel: "profile",
    deleteFn: deleteProfile,
    onChanged: onRefresh,
  });
  const placeholder = placeholderService(project.allServices);
  const [configDraft, setConfigDraft] = useState<string>();
  // How the config page was opened from the broken .lpm.yml's bar.
  const [repoFix, setRepoFix] = useState<"line" | "fix">();

  const [terminalCount, setTerminalCount] = useState(() => {
    const saved = getProjectTerminals(project.name);
    return (countPersistedTabs(saved.panes) || (saved.terminals?.length ?? 0)) + countPageTabs(project.name);
  });

  useEffect(() => {
    setHistoryEntries(getProjectTerminals(project.name).history ?? []);
  }, [project.name, terminalCount]);

  // A tab closed behind the undo toast files its session ~3s later, with no tree
  // change to re-run the effect above.
  useEffect(
    () =>
      subscribeTerminalsChanged(() => {
        setHistoryEntries(getProjectTerminals(project.name).history ?? []);
      }),
    [project.name],
  );

  const terminalRef = useRef<TerminalViewHandle>(null);

  const { theme: terminalTheme, themeStyle } = useTerminalTheme();
  const { fontSize, zoomIn, zoomOut } = useTerminalFontSize();
  const paneStatus = usePaneStatus(project.statusEntries, project.seenEntries);
  const actionsModel = useActionsByDisplay(project.actions, project.zones);
  const { layout: actionsLayout } = actionsModel;

  const keysActive = visible && focused;
  const { detailView, switchDetailView } = useDetailView({
    projectName: project.name,
    visible,
    keysActive,
  });

  const handleNewTerminal = useCallback((shell?: string) => {
    switchDetailView("terminal");
    terminalRef.current?.createTerminal(false, shell);
  }, [switchDetailView]);
  // With no pane for ⌘T's popup to open on, the empty state shows it.
  const [newTabAsked, setNewTabAsked] = useState(false);
  const handleNewTab = useCallback(() => {
    switchDetailView("terminal");
    if (terminalRef.current?.openNewTab() === false) setNewTabAsked(true);
  }, [switchDetailView]);
  const clearNewTabAsked = useCallback(() => setNewTabAsked(false), []);
  useKeyboardShortcut({ key: "t", meta: true }, handleNewTab, keysActive);

  const projectActions = useProjectActions({
    projectName: project.name,
    terminalViewRef: terminalRef,
    onSwitchToTerminal: () => switchDetailView("terminal"),
  });
  const { runningAction, handleRunAction, modals: actionModals } = projectActions;
  const runFromPage = usePageRunner(project.actions, handleRunAction);

  const actionWizardOpen = newActionAt !== null || editingAction !== null;
  const runFromShortcut = useShortcutRun(project.name, handleRunAction);
  useActionShortcuts(
    project.actions,
    runFromShortcut,
    keysActive && !actionWizardOpen,
  );

  // Queued tasks (actions or ad-hoc commands) to run in this project: "Bulk
  // Duplicate" fans them across fresh copies, and the CLI / mobile `run` relay
  // queues them into an already-open project. This detail stays mounted (App
  // keeps every visited project alive) even while hidden, so tasks launch in the
  // background. Run once per `nonce` (a fresh queue bumps it) with a ref latch so
  // StrictMode's double-invoke doesn't spawn twice.
  const spawnTasks = useAppStore((s) => s.spawnTasks[project.name]);
  const consumeSpawnTasks = useAppStore((s) => s.consumeSpawnTasks);
  const spawnConsumed = useRef(0);
  useEffect(() => {
    if (!spawnTasks?.tasks.length || spawnConsumed.current === spawnTasks.nonce)
      return;
    const actions = project.actions ?? [];
    spawnConsumed.current = spawnTasks.nonce;
    consumeSpawnTasks(project.name);
    for (const task of spawnTasks.tasks) {
      const request = task.kind === "fork" ? undefined : task.request;
      const report = request === undefined ? undefined : (opened: OpenedTab) => reportOpenedTab(request, opened);
      if (task.kind === "command") {
        switchDetailView("terminal");
        const prompt = spawnPrompt(task, task.command);
        void terminalRef.current
          ?.createTerminalWithCmd(commandName(task.command) || "Command", task.command, {
            cwd: task.cwd,
            prompt,
            launchModel: task.launchModel,
          })
          .then((tab) =>
            report?.(
              tab
                ? {
                    tab,
                    cmd: task.command,
                    prompted: !!prompt?.length,
                    warning: unusedPrompt(task, { cmd: task.command, type: "terminal" }),
                  }
                : { error: `couldn't open a terminal in ${project.name}` },
            ),
          );
      } else if (task.kind === "fork") {
        switchDetailView("terminal");
        // Claude keys transcripts by cwd, so the source session must land in
        // this copy's session directory before the fork command can resume it.
        const session = task.claudeSession;
        const ready = session
          ? CopyClaudeSessionForFork(
              session.sourceProject,
              project.name,
              session.sessionId,
              undefined,
              session.at,
              session.forkId,
            )
          : Promise.resolve();
        const forkTask = task;
        ready
          .then(() =>
            terminalRef.current?.createTerminalWithCmd(forkTask.label, forkTask.command, {
              prompt: forkTask.prompt,
              actionName: forkTask.actionName,
              emoji: forkTask.emoji,
              color: forkTask.color,
              startCmd: forkTask.startCmd,
              resumeCmd: forkTask.resumeCmd,
              memory: forkTask.memory,
            }),
          )
          .catch((err) =>
            toast.error(
              `Couldn't continue the session in ${shownName(project.name)}: ${String(err)}`,
            ),
          );
      } else {
        const run = (action: ActionInfo | null) => {
          if (action) {
            handleRunAction(action, {
              prompt: spawnPrompt(task, action.cmd),
              launchModel: task.launchModel,
              fixedAccount: task.fixedAccount,
              onTab: report && ((opened) => report({ ...opened, warning: unusedPrompt(task, action) })),
            });
            return;
          }
          toast.error(
            `Couldn't run "${task.actionName}" in ${shownName(project.name)} — no matching action.`,
          );
          report?.({ error: `no action "${task.actionName}" in ${project.name}` });
        };
        const listed = resolveRunnableAction(actions, task.actionName);
        if (listed) run(listed);
        else void actionFromConfig(project.name, task.actionName).then(run);
      }
    }
  }, [spawnTasks, project.actions, project.name, consumeSpawnTasks, handleRunAction, switchDetailView]);

  // Run an action / open a terminal on behalf of the mobile app, on screen or
  // not (see triggerRemoteAction); run once per `nonce` (a repeat request bumps
  // it) with a ref latch so StrictMode's double-invoke doesn't spawn twice.
  const pendingRemoteActions = useAppStore((s) => s.pendingRemoteActions);
  const clearPendingRemoteActions = useAppStore((s) => s.clearPendingRemoteActions);
  const selectedProject = useAppStore((s) => s.selected);
  const remoteActionsConsumed = useRef(new Set<number>());
  useEffect(() => {
    const due = pendingRemoteActions.filter(
      (r) =>
        r.projectName === project.name &&
        (r.background || selectedProject === project.name) &&
        !remoteActionsConsumed.current.has(r.nonce),
    );
    if (!due.length) return;
    for (const r of due) remoteActionsConsumed.current.add(r.nonce);
    clearPendingRemoteActions(due.map((r) => r.nonce));
    for (const { action, inputValues, confirmed, background, tab } of due) {
      if (!background) switchDetailView("terminal");
      if (action) {
        const found = resolveRunnableAction(project.actions ?? [], action);
        if (found) {
          handleRunAction(found, {
            inputValues: inputValues ?? {},
            skipPrompts: confirmed ?? false,
            background,
            prompt: tab?.prompt,
          });
          const unused = unusedPrompt({ prompt: tab?.prompt }, found);
          if (unused) toast(unused);
        } else
          toast.error(
            `Couldn't run "${action}" in ${shownName(project.name)} — no matching action.`,
          );
      } else if (tab?.agent) {
        const { todoId } = tab.agent;
        launchRemoteAgent(
          terminalRef.current,
          project.actions ?? [],
          tab.agent,
          background,
          todoId ? (tabId) => void attachTodoTab(todoId, todoTabRef(project.name, tabId)) : undefined,
        );
      } else if (tab?.resume) {
        resumeRemoteSession(terminalRef.current, project.name, tab.resume);
      } else {
        terminalRef.current?.createTerminal(background, undefined, tab?.typed);
      }
    }
  }, [
    pendingRemoteActions,
    selectedProject,
    project.name,
    project.actions,
    handleRunAction,
    switchDetailView,
    clearPendingRemoteActions,
  ]);

  // Sidebar context menu asked to open this project's config/notes/AI/memory
  // view. The store selected+mounted us; switch the local detail view once per
  // nonce.
  const pendingDetailView = useAppStore((s) => s.pendingDetailView);
  const clearPendingDetailView = useAppStore((s) => s.clearPendingDetailView);
  const detailViewConsumed = useRef(0);
  useEffect(() => {
    if (
      !pendingDetailView ||
      pendingDetailView.projectName !== project.name ||
      selectedProject !== project.name ||
      detailViewConsumed.current === pendingDetailView.nonce
    ) {
      return;
    }
    detailViewConsumed.current = pendingDetailView.nonce;
    const view = pendingDetailView.view;
    clearPendingDetailView();
    // Memory, Notes and Automations are tabs of the terminal pane, so it comes
    // back from whichever view covered it.
    if (view === "memory") {
      switchDetailView("terminal");
      terminalRef.current?.openMemory();
    } else if (view === "notes") {
      switchDetailView("terminal");
      void terminalRef.current?.openNotesTab();
    } else if (view === "automations") {
      switchDetailView("terminal");
      void terminalRef.current?.openAutomationsTab();
    } else switchDetailView(view);
  }, [pendingDetailView, selectedProject, project.name, switchDetailView, clearPendingDetailView]);

  useRemoteTerminalOps(project.name, terminalRef);
  usePaletteRequests(project.name, selectedProject === project.name, terminalRef, switchDetailView);

  // A cross-project view asked to put one of our terminals on screen. The store
  // selected+mounted us; focus the tab once per nonce.
  const pendingFocusTerminal = useAppStore((s) => s.pendingFocusTerminal);
  const clearPendingFocusTerminal = useAppStore((s) => s.clearPendingFocusTerminal);
  const focusTerminalConsumed = useRef(0);
  useEffect(() => {
    if (
      !pendingFocusTerminal ||
      pendingFocusTerminal.projectName !== project.name ||
      selectedProject !== project.name ||
      focusTerminalConsumed.current === pendingFocusTerminal.nonce
    ) {
      return;
    }
    focusTerminalConsumed.current = pendingFocusTerminal.nonce;
    const { terminalId } = pendingFocusTerminal;
    clearPendingFocusTerminal();
    switchDetailView("terminal");
    terminalRef.current?.focusTerminalById(terminalId);
  }, [pendingFocusTerminal, selectedProject, project.name, clearPendingFocusTerminal, switchDetailView]);

  // A port link or the sidebar asked to show one of our servers' pages.
  useBrowserRequests(project.name, selectedProject === project.name, (request) => {
    switchDetailView("terminal");
    void terminalRef.current?.openBrowserAt(request.url, request.label, request.paneId);
  });

  // A peer Mac spawned a terminal on this host; adopt its pty as a tab. No
  // `selected` guard — the project is kept mounted (visited) so a hidden detail
  // still surfaces the tab in its live tree.
  const pendingAdoptTerminal = useAppStore((s) => s.pendingAdoptTerminal);
  const clearPendingAdoptTerminal = useAppStore((s) => s.clearPendingAdoptTerminal);
  const adoptTerminalConsumed = useRef(0);
  useEffect(() => {
    if (
      !pendingAdoptTerminal ||
      pendingAdoptTerminal.projectName !== project.name ||
      adoptTerminalConsumed.current === pendingAdoptTerminal.nonce
    ) {
      return;
    }
    adoptTerminalConsumed.current = pendingAdoptTerminal.nonce;
    const { id, label, opts } = pendingAdoptTerminal;
    clearPendingAdoptTerminal();
    terminalRef.current?.adoptTerminal(id, label, opts);
  }, [pendingAdoptTerminal, project.name, clearPendingAdoptTerminal]);

  // Mirror: a peer closed a terminal it spawned here. Keyed by pty id, not
  // project — every mounted detail attempts the removal; only the one whose live
  // tree holds that id drops the tab (others no-op). Not project-guarded.
  const pendingRemoveTerminal = useAppStore((s) => s.pendingRemoveTerminal);
  const clearPendingRemoveTerminal = useAppStore((s) => s.clearPendingRemoveTerminal);
  const removeTerminalConsumed = useRef(0);
  useEffect(() => {
    if (
      !pendingRemoveTerminal ||
      removeTerminalConsumed.current === pendingRemoveTerminal.nonce
    ) {
      return;
    }
    removeTerminalConsumed.current = pendingRemoveTerminal.nonce;
    terminalRef.current?.removeAdoptedTerminal(pendingRemoveTerminal.id);
    clearPendingRemoveTerminal();
  }, [pendingRemoveTerminal, clearPendingRemoveTerminal]);

  const parentProject = useAppStore((s) => findParentProject(project, s.projects));
  const displayName = projectDisplayName(project, parentProject);
  const projectPeerSlug = peerSlugOf(project.root);
  const machineName = projectPeerSlug ? peerAlias(peerState.peers, projectPeerSlug) : undefined;
  const machinePeer = projectPeerSlug ? peerState.peers.find((p) => p.slug === projectPeerSlug) : undefined;

  const reorderActions = useAppStore((s) => s.reorderActions);
  const previewReorderActions = useAppStore((s) => s.previewReorderActions);
  const handleMoveActions = useCallback(
    (next: ActionsLayout, before: ActionsLayout) => reorderActions(project.name, next, before),
    [reorderActions, project.name],
  );
  const handlePreviewActions = useCallback(
    (next: ActionsLayout) => previewReorderActions(project.name, next),
    [previewReorderActions, project.name],
  );
  // Ref-tracked so the overlay renderer stays stable across every preview
  // re-render — dnd-kit holds the renderOverlay reference for the duration of
  // the drag, so a fresh function each frame would cause needless DragOverlay
  // reconciliation.
  const actionsRef = useRef(project.actions);
  actionsRef.current = project.actions;
  const modelRef = useRef(actionsModel);
  modelRef.current = actionsModel;
  const themeStyleRef = useRef(themeStyle);
  themeStyleRef.current = themeStyle;
  const renderActionOverlay = useCallback(
    (id: string, overGroup: ActionGroup | null, nestInto: string | null) => (
      <ActionDragOverlay
        id={id}
        overGroup={overGroup}
        nestInto={nestInto}
        footerStyle={themeStyleRef.current}
        actions={actionsRef.current ?? []}
        model={modelRef.current}
        projectName={project.name}
      />
    ),
    [project.name],
  );
  const zones = project.zones;
  const openListOf = useCallback(
    (zone: string) => openListKey(project.name, zones?.find((candidate) => candidate.name === zone) ?? { name: zone }),
    [project.name, zones],
  );

  const levelMapRef = useRef<LevelMap>(new Map());
  // A drag's previews hand project.actions a new identity on every move
  // between rows without touching any config file.
  const {
    dragging: actionsDragging,
    draggingRef: actionsDraggingRef,
    onDragActiveChange: handleActionsDragActive,
  } = useActionsDragging();
  useEffect(() => {
    // Hidden instances stay mounted (App keeps every visited project's
    // detail alive); skipping them avoids re-reading all three config
    // layers per project on every refresh.
    if (!visible || actionsDraggingRef.current) return;
    let cancelled = false;
    loadLevelMap(project.name).then((m) => {
      if (!cancelled) levelMapRef.current = m;
    });
    return () => {
      cancelled = true;
    };
  }, [project.name, project.actions, visible]);

  const levelOf = useCallback((id: string) => levelOfMap(levelMapRef.current, id), []);
  const canNest = useCallback(
    (activeId: string, targetId: string) => {
      const level = levelOf(activeId);
      return level !== null && level === levelOf(targetId);
    },
    [levelOf],
  );
  const isMenu = useCallback(
    (id: string) => !!(actionsRef.current ?? []).find((a) => a.name === id)?.children?.length,
    [],
  );
  const applyStructuralOp = useAppStore((s) => s.applyStructuralOp);
  const handleStructural = useCallback(
    (op: StructuralOp) => {
      const level = levelOf(structuralSubject(op));
      if (!level) {
        toast.error("This menu comes from shared settings and can't be changed here");
        return false;
      }
      void applyStructuralOp(project.name, op, level);
      return true;
    },
    [applyStructuralOp, project.name, levelOf],
  );

  const withLoading = async (fn: () => Promise<void>) => {
    setLoading(true);
    try {
      await fn();
    } finally {
      setLoading(false);
    }
  };
  // Start/stop/service actions all snap back to the terminal so the
  // user lands where the new state will be visible. Restart, in
  // contrast, runs through plain withLoading because it doesn't change
  // which detail view makes sense.
  const runAndShowTerminal = (fn: () => Promise<void>) =>
    withLoading(async () => {
      await fn();
      switchDetailView("terminal");
    });

  const handleStart = () => runAndShowTerminal(() => onStart(project.name, projectStartProfile(project)));
  const handleStop = () => runAndShowTerminal(() => onStop(project.name));
  const startProject = useAppStore((s) => s.startProject);
  const restartProject = useAppStore((s) => s.restartProject);
  const handleRestart = () => {
    setShowProfileMenu(false);
    void withLoading(() => restartProject(project.name, project.activeProfile));
  };
  const handleToggleServiceClick = (serviceName: string) =>
    runAndShowTerminal(() => onToggleService(project.name, serviceName));
  const handlePickProfile = (profile: string) => {
    setShowProfileMenu(false);
    runAndShowTerminal(() => onStart(project.name, profile));
  };

  // Snapshotted when the picker opens: which conversations are already on
  // screen, so it can offer their tab instead of a duplicate agent, and which
  // rows the user has hidden.
  const handleOpenHistory = useCallback(() => {
    setOpenSessions(terminalRef.current?.liveAgentSessions() ?? new Map());
    setHiddenSessions(new Set(getProjectTerminals(project.name).hiddenSessions ?? []));
    setShowHistory(true);
  }, [project.name]);

  const handleResumeSession = useCallback(
    (row: SessionRow) => {
      setShowHistory(false);
      switchDetailView("terminal");
      terminalRef.current?.resumeFromHistory({
        label: row.label,
        sessionTitle: row.title,
        sessionTitleId: row.sessionTitleId,
        sessionTitleSource: row.sessionTitleSource,
        resumeCmd: row.resumeCmd,
        actionName: row.actionName,
        closedAt: row.updatedAt,
      });
    },
    [switchDetailView],
  );

  const handleFocusTerminal = useCallback(
    (terminalId: string) => {
      setShowHistory(false);
      switchDetailView("terminal");
      terminalRef.current?.focusTerminalById(terminalId);
    },
    [switchDetailView],
  );

  // The transcript stays on disk and would be listed again, so the row key is
  // what gets remembered; dropping the history entry too keeps a stale one from
  // resurrecting the row under a different key.
  const handleForgetHistory = useCallback(
    async (row: SessionRow) => {
      const next = removeHistoryEntry(
        hideSession(getProjectTerminals(project.name), row.key),
        row.resumeCmd,
      );
      await saveProjectTerminals(project.name, next);
      setHiddenSessions(new Set(next.hiddenSessions ?? []));
      setHistoryEntries(next.history ?? []);
    },
    [project.name],
  );

  const handleRestoreHidden = useCallback(async () => {
    const next = clearHiddenSessions(getProjectTerminals(project.name));
    await saveProjectTerminals(project.name, next);
    setHiddenSessions(new Set(next.hiddenSessions ?? []));
  }, [project.name]);

  const runningServiceNames = useMemo(
    () => (project.running ? new Set(liveServices(project).map((s) => s.name)) : null),
    [project.running, project.services],
  );

  // Side-by-side columns are told apart by their names, so they always show.
  const showProjectName = getSettings().showProjectName !== false || onCloseColumn !== undefined;
  const existingActionKeys = useMemo(
    () => (project.actions ?? []).map((action) => action.name),
    [project.actions],
  );

  // An external config edit can delete the action while its menu is
  // open; acting on the vanished name would persist a ghost entry.
  useEffect(() => {
    if (actionMenu && !existingActionKeys.includes(actionMenu.action.name)) setActionMenu(null);
  }, [actionMenu, existingActionKeys]);
  // The form can still move a new action to another row or into a zone, so it
  // starts past all of them: every action's position (a zone can hold more
  // buttons than the rows have items) and each row's end (which counts its zones).
  const newActionPosition = Math.max(
    nextActionPosition(project.actions ?? []),
    actionsModel.nextHeaderPosition,
    actionsModel.nextFooterPosition,
  );
  useEffect(() => {
    if (detailView !== "config") setRepoFix(undefined);
  }, [detailView]);

  const showEmptyState = !project.running && detailView === "terminal" && terminalCount === 0;
  useEffect(() => {
    if (!showEmptyState) setNewTabAsked(false);
  }, [showEmptyState, newTabAsked]);

  // A link's prompt for this project waits in its new-tab box. A project that
  // just opened may still be bringing its tabs back, so the box is asked for
  // until there is a pane to show it on.
  const seedNonce = useLaunchpadSeed((s) => (s.seed?.projectName === project.name ? s.seed.nonce : null));
  const emptyStateRef = useRef(showEmptyState);
  emptyStateRef.current = showEmptyState;
  useEffect(() => {
    if (seedNonce === null) return;
    switchDetailView("terminal");
    let tries = 0;
    let timer = 0;
    const ask = () => {
      if (emptyStateRef.current) return setNewTabAsked(true);
      if (terminalRef.current?.openNewTab(true) || ++tries > 20) return;
      timer = window.setTimeout(ask, 150);
    };
    timer = window.setTimeout(ask, 0);
    return () => window.clearTimeout(timer);
  }, [seedNonce, switchDetailView]);

  const {
    wrapped: actionsWrapped,
    rowRef: headerRowRef,
    innerRef: innerContainerRef,
  } = useOverflowWrap(
    [
      headerWrapKey(actionsLayout, project.zones ?? []),
      showProjectName,
      project.running,
      project.allServices.length,
    ],
    actionsDragging,
    (row) => headerSlack(row, !!machineName),
  );

  const handleActionContextMenu = useCallback((e: MouseEvent, action: ActionInfo) => {
    e.preventDefault();
    setActionMenu({ x: e.clientX, y: e.clientY, action });
  }, []);

  const handleZoneContextMenu = useCallback((e: MouseEvent, zone: ZoneInfo) => {
    e.preventDefault();
    setZoneMenu({ x: e.clientX, y: e.clientY, zone });
  }, []);

  // An external edit can remove the zone while its menu is open; resizing
  // the vanished name would recreate it.
  useEffect(() => {
    if (zoneMenu && !(project.zones ?? []).some((zone) => zone.name === zoneMenu.zone.name)) {
      setZoneMenu(null);
    }
  }, [zoneMenu, project.zones]);

  // A null group means an external edit moved the action mid-menu; both
  // destinations stay enabled so it can still be placed.
  const actionMenuMove = useMemo(() => {
    if (!actionMenu) return null;
    const name = actionMenu.action.name;
    const group = groupOf(actionsLayout, name);
    const row: string[] = group ? listOf(actionsLayout, group) : [];
    const idx = row.indexOf(name);
    return {
      group,
      canMoveLeft: idx > 0,
      canMoveRight: idx !== -1 && idx < row.length - 1,
      toGroup: (target: ActionGroup) => {
        const next = applyMove(actionsLayout, name, {
          group: target,
          index: listOf(actionsLayout, target).length,
        });
        reorderActions(project.name, next);
        showMoveTarget(project.name, target);
        if (target === "footer" && detailView !== "terminal") toast("Moved to footer");
      },
      left: () => {
        if (group) reorderActions(project.name, applyMove(actionsLayout, name, { group, index: idx - 1 }));
      },
      right: () => {
        if (group) reorderActions(project.name, applyMove(actionsLayout, name, { group, index: idx + 1 }));
      },
    };
  }, [actionMenu, actionsLayout, reorderActions, project.name, detailView]);

  const actionMenuZone = actionMenu
    ? zoneOfButton(actionsLayout, project.zones ?? [], actionMenu.action.name)
    : undefined;

  const handleConfirmDeleteAction = async () => {
    if (!actionToDelete) return;
    setDeletingAction(true);
    try {
      await deleteAction(project.name, actionToDelete.name, actionToDelete.repoWaits);
      toast.success(`Deleted ${actionToDelete.label || actionToDelete.name}`);
      setActionToDelete(null);
      onRefresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete action");
    } finally {
      setDeletingAction(false);
    }
  };

  const hasZones = actionsModel.headerItems.some((item) => item.kind === "zone");
  const actionsSnapshot = { actions: project.actions ?? [], zones: project.zones ?? [], layout: actionsLayout };
  const headerActionsNode = (
    <HeaderActions
      items={actionsModel.headerItems}
      layout={actionsLayout}
      wrapped={actionsWrapped}
      alignTop={hasZones}
      projectName={project.name}
      disabled={runningAction !== null}
      onRun={handleRunAction}
      onContextMenu={handleActionContextMenu}
      onZoneContextMenu={handleZoneContextMenu}
      onAddAction={() => setNewActionAt("header")}
    />
  );

  const controlsNode = (
    <Controls
      project={project}
      peerViaSsh={peerState.peers.some((p) => p.slug === projectPeerSlug && !!p.sshHost)}
      loading={loading}
      runningServiceNames={runningServiceNames}
      showProfileMenu={showProfileMenu}
      profileMenuRef={profileMenuRef}
      onToggleProfileMenu={() => setShowProfileMenu((v) => !v)}
      onStart={handleStart}
      onStop={handleStop}
      onRestart={handleRestart}
      onPickProfile={handlePickProfile}
      onToggleService={handleToggleServiceClick}
      onAddService={() => {
        setShowProfileMenu(false);
        serviceEditor.startCreate();
      }}
      onAddProfile={() => {
        setShowProfileMenu(false);
        profileEditor.startCreate();
      }}
      onEditService={(service) => {
        setShowProfileMenu(false);
        serviceEditor.startEdit(service);
      }}
      onEditProfile={(profile) => {
        setShowProfileMenu(false);
        profileEditor.startEdit(profile);
      }}
      onContextMenuService={serviceEditor.showContextMenu}
      onContextMenuProfile={profileEditor.showContextMenu}
    />
  );

  const noServicesBar = placeholder && (
    <NoServicesBar
      projectName={project.name}
      placeholder={placeholder.name}
      onAddService={serviceEditor.startCreate}
      onEditDraft={(yaml) => {
        setConfigDraft(yaml);
        switchDetailView("config");
      }}
      onChanged={onRefresh}
    />
  );

  // Rules of Hooks: the configError branch must come after every hook so
  // a project flipping between error and ok renders the same hook count.
  if (project.configError) {
    return (
      <ConfigErrorView
        projectName={project.name}
        displayName={displayName}
        error={project.configError}
        showProjectName={showProjectName}
        sidebarCollapsed={sidebarCollapsed}
        showConfigEditor={detailView === "config"}
        isRemote={project.isRemote}
        onShowConfigEditor={() => switchDetailView("config")}
        onCloseConfigEditor={() => switchDetailView("terminal")}
        onRefresh={onRefresh}
      />
    );
  }

  const subpageBack = { label: displayName, onClick: () => switchDetailView("terminal") };

  return (
    <PageRunContext.Provider value={runFromPage}>
      <ActionsDnd
        layout={actionsLayout}
        onMove={handleMoveActions}
        onPreview={handlePreviewActions}
        onStructural={handleStructural}
        canNest={canNest}
        isMenu={isMenu}
        renderOverlay={renderActionOverlay}
        onDragActiveChange={handleActionsDragActive}
        openListOf={openListOf}
      >
        <div className="flex h-full flex-col">
          <Header
            projectName={displayName}
            machineName={machineName}
            machinePeer={machinePeer}
            sshHost={project.isRemote ? (project.sshHost ?? "") : undefined}
            wslDistro={isWindows ? wslDistroOf(project.root) : null}
            badges={
              <ProjectGalleryChip
                project={project.name}
                label={displayName}
                open={detailView === "gallery"}
                onToggle={() => switchDetailView(detailView === "gallery" ? "terminal" : "gallery")}
              />
            }
            showProjectName={showProjectName}
            sidebarCollapsed={sidebarCollapsed}
            rowRef={headerRowRef}
            innerRef={innerContainerRef}
            actionsWrapped={actionsWrapped}
            actions={headerActionsNode}
            controls={controlsNode}
            trailing={onCloseColumn && <CloseColumnButton onClose={onCloseColumn} />}
            dimmed={onCloseColumn !== undefined && !focused}
            alignTop={hasZones}
            onRowContextMenu={rowMenu.onHeaderContextMenu}
          />

          {follow && (
            <SyncedBar follow={follow} macName={peerAlias(peerState.peers, follow.slug)} />
          )}

          {project.repoConfigError && detailView !== "config" && (
            <RepoConfigErrorBar
              problem={project.repoConfigError}
              onOpen={(how) => {
                setRepoFix(how);
                switchDetailView("config");
              }}
            />
          )}

          {project.heldCommands?.length ? (
            <HeldCommandsBar projectName={project.name} commands={project.heldCommands} />
          ) : null}

          {project.repoConfigError ? null : project.isRemote ? noServicesBar : (
            <RepoSetupBar projectName={project.name} services={project.allServices} otherwise={noServicesBar} />
          )}

          <StartCheckBar
            projectName={project.name}
            projectLabel={displayName}
            projectRoot={project.root}
            running={project.running}
            visible={visible}
            onStart={(profile) => void runAndShowTerminal(() => startProject(project.name, profile, true))}
          />

          <TerminalPane
            active={detailView === "terminal"}
            visible={visible}
            keysActive={focused}
            showEmptyState={showEmptyState}
            onNewTerminal={handleNewTerminal}
            onEditService={(name) => {
              const service = project.allServices.find((s) => s.name === name);
              if (service) serviceEditor.startEdit(service);
            }}
            actions={project.actions}
            newTabAsked={newTabAsked}
            onNewTabHandled={clearNewTabAsked}
            themeStyle={themeStyle}
            terminalRef={terminalRef}
            projectName={project.name}
            projectLabel={displayName}
            projectRoot={project.root}
            services={project.running ? project.services : EMPTY_SERVICES}
            terminalTheme={terminalTheme}
            fontSize={fontSize}
            paneStatus={paneStatus}
            footerItems={actionsModel.footerItems}
            layout={actionsLayout}
            disabled={runningAction !== null}
            onTerminalCountChange={setTerminalCount}
            onZoomIn={zoomIn}
            onZoomOut={zoomOut}
            onRunAction={handleRunAction}
            onActionContextMenu={handleActionContextMenu}
            onZoneContextMenu={handleZoneContextMenu}
            onFooterContextMenu={rowMenu.onFooterContextMenu}
            onResumeSession={handleOpenHistory}
            sessionHistory={historyEntries}
            hiddenSessions={hiddenSessions}
            onResumeRow={handleResumeSession}
          />

          {detailView === "config" && (
            <div className="mt-1.5 -mx-6 -mb-6 flex flex-1 flex-col overflow-hidden">
              <ConfigEditor
                projectName={project.name}
                onSaved={onRefresh}
                back={subpageBack}
                isRemote={project.isRemote}
                repoError={project.repoConfigError?.error}
                startWith={repoFix}
                startOn={repoFix ? "repo" : "user"}
                draft={configDraft}
                onDraftTaken={() => setConfigDraft(undefined)}
              />
            </div>
          )}
          {detailView === "ai" && (
            <div className="mt-1.5 -mx-6 -mb-6 flex min-h-0 flex-1 flex-col overflow-hidden">
              <ProjectAIInstructions projectName={project.name} back={subpageBack} />
            </div>
          )}
          {detailView === "sites" && (
            <div className="mt-1.5 -mx-6 -mb-6 flex min-h-0 flex-1 flex-col overflow-hidden">
              <SitesPage projectName={project.name} visible={visible} back={subpageBack} />
            </div>
          )}
          {detailView === "gallery" && (
            <div className="mt-1.5 -mx-6 -mb-6 flex min-h-0 flex-1 flex-col overflow-hidden px-6 pt-5">
              <GalleryPage home={project.name} back={subpageBack} shown={visible} />
            </div>
          )}

          <Modals projectName={project.name} actionModals={actionModals} />

          <ActionWizard
            open={actionWizardOpen}
            projectName={project.name}
            projectLabel={displayName}
            actions={project.actions}
            existingActionKeys={existingActionKeys}
            nextPosition={newActionPosition}
            projectRoot={project.root}
            isRemote={project.isRemote}
            zones={project.zones ?? []}
            initialDisplay={newActionAt ?? "header"}
            editing={editingAction}
            onClose={() => {
              setNewActionAt(null);
              setEditingAction(null);
            }}
            onSaved={() => onRefresh()}
            onCreated={(key) => placeNewActionLast(project.name, key)}
          />

          {showHistory && (
            <ResumeSessionModal
              projectName={project.name}
              history={historyEntries}
              openSessions={openSessions}
              hidden={hiddenSessions}
              onResume={handleResumeSession}
              onFocusTerminal={handleFocusTerminal}
              onForget={handleForgetHistory}
              onRestoreHidden={handleRestoreHidden}
              onClose={() => setShowHistory(false)}
            />
          )}

          {actionMenu && actionMenuMove && (
            <ActionContextMenu
              x={actionMenu.x}
              y={actionMenu.y}
              currentGroup={actionMenuMove.group}
              canMoveLeft={actionMenuMove.canMoveLeft}
              canMoveRight={actionMenuMove.canMoveRight}
              onMoveTo={actionMenuMove.toGroup}
              onMoveLeft={actionMenuMove.left}
              onMoveRight={actionMenuMove.right}
              zone={actionMenuZone}
              onZoneMenu={(zone) => setZoneMenu({ x: actionMenu.x, y: actionMenu.y, zone })}
              zoneTargets={zoneTargetsFor(project.zones ?? [], actionMenuMove.group)}
              actionLabel={actionMenu.action.label || actionMenu.action.name}
              onNewZone={
                actionMenuMove.group === null
                  ? undefined
                  : () => void createZoneAround(project.name, actionsSnapshot, actionMenu.action.name)
              }
              onEdit={() => setEditingAction(actionMenu.action)}
              canUngroup={!!actionMenu.action.children?.length}
              onUngroup={() => handleStructural({ kind: "ungroup", path: actionMenu.action.name })}
              onDelete={() => setActionToDelete(actionMenu.action)}
              onClose={() => setActionMenu(null)}
              runAfter={
                canRunAfter(actionMenu.action) && (
                  <ActionRunAfterItems
                    key={actionMenu.action.name}
                    projectName={project.name}
                    projectRoot={project.root}
                    action={actionMenu.action}
                    onClose={() => setActionMenu(null)}
                  />
                )
              }
            />
          )}

          <ZoneMenus
            projectName={project.name}
            layout={actionsLayout}
            menu={zoneMenu}
            onClose={() => setZoneMenu(null)}
            onNewAction={setNewActionAt}
          />

          <RowMenus
            projectName={project.name}
            snapshot={actionsSnapshot}
            menu={rowMenu.menu}
            onClose={rowMenu.close}
            onNewAction={setNewActionAt}
          />

          <ConfirmDialog
            open={actionToDelete !== null}
            title="Delete action?"
            body={
              <>
                Remove <span className="font-medium text-[var(--text-primary)]">{actionToDelete?.label || actionToDelete?.name}</span> from this project's config. This cannot be undone.
              </>
            }
            confirmLabel="Delete"
            variant="destructive"
            disabled={deletingAction}
            onCancel={() => setActionToDelete(null)}
            onConfirm={handleConfirmDeleteAction}
          />

          <ServiceForm
            open={serviceEditor.formOpen}
            projectName={project.name}
            services={project.allServices}
            profiles={project.profiles}
            editing={serviceEditor.editing}
            replaces={placeholder?.name}
            onClose={serviceEditor.closeForm}
            onSaved={onRefresh}
            onDelete={
              serviceEditor.editing && project.allServices.length > 1
                ? serviceEditor.requestDelete
                : undefined
            }
            onPickService={serviceEditor.startEdit}
            onPickProfile={(profile) => {
              serviceEditor.closeForm();
              profileEditor.startEdit(profile);
            }}
          />

          {serviceEditor.contextMenu && (
            <ServiceContextMenu
              x={serviceEditor.contextMenu.x}
              y={serviceEditor.contextMenu.y}
              onEdit={serviceEditor.editFromContextMenu}
              onDelete={serviceEditor.deleteFromContextMenu}
              onClose={serviceEditor.closeContextMenu}
            />
          )}

          <DeleteServiceDialog
            project={project}
            service={serviceEditor.toDelete}
            deleting={serviceEditor.deleting}
            onCancel={serviceEditor.cancelDelete}
            onConfirm={serviceEditor.confirmDelete}
          />

          <ProfileForm
            open={profileEditor.formOpen}
            projectName={project.name}
            services={project.allServices}
            profiles={project.profiles}
            editing={profileEditor.editing}
            onClose={profileEditor.closeForm}
            onSaved={onRefresh}
            onDelete={profileEditor.editing ? profileEditor.requestDelete : undefined}
            onPickService={(service) => {
              profileEditor.closeForm();
              serviceEditor.startEdit(service);
            }}
            onPickProfile={profileEditor.startEdit}
          />

          {profileEditor.contextMenu && (
            <ProfileContextMenu
              x={profileEditor.contextMenu.x}
              y={profileEditor.contextMenu.y}
              onEdit={profileEditor.editFromContextMenu}
              onDelete={profileEditor.deleteFromContextMenu}
              onClose={profileEditor.closeContextMenu}
            />
          )}

          <ConfirmDialog
            open={profileEditor.toDelete !== null}
            title="Delete profile?"
            body={
              <>
                Remove{" "}
                <span className="font-medium text-[var(--text-primary)]">
                  {profileEditor.toDelete?.name}
                </span>{" "}
                from this project's config. The services it bundled stay.
              </>
            }
            confirmLabel="Delete"
            variant="destructive"
            disabled={profileEditor.deleting}
            onCancel={profileEditor.cancelDelete}
            onConfirm={profileEditor.confirmDelete}
          />
        </div>
      </ActionsDnd>
    </PageRunContext.Provider>
  );
}
