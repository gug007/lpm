import { useEffect, useMemo, useState } from "react";
import { RunAfterArmDialog } from "./components/RunAfterArmDialog";
import { startRunAfterRunner } from "./runAfter/runner";
import { Sidebar } from "./components/Sidebar";
import { ProjectColumns } from "./components/ProjectColumns";
import { BoardView } from "./components/board/BoardView";
import { useBoard } from "./store/board";
import { GlobalTerminalsView } from "./components/GlobalTerminalsView";
import { StatsView } from "./components/StatsView";
import { PortsView } from "./components/ports/PortsView";
import { ArchiveView } from "./components/archive/ArchiveView";
import { DiskView } from "./components/disk/DiskView";
import { LessonsView } from "./components/lessons/LessonsView";
import { GalleryPage } from "./components/gallery/GalleryPage";
import { TodosView } from "./components/todos/TodosView";
import { ArchivedProjectBar } from "./components/archive/ArchivedProjectBar";
import { ArchiveProjectDialog } from "./components/archive/ArchiveProjectDialog";
import { useCloseLeftArchived } from "./hooks/useCloseLeftArchived";
import { useProjectArchiveSync } from "./hooks/useProjectArchiveSync";
import { useGallerySync } from "./hooks/useGallerySync";
import { useMakingVideosSync } from "./hooks/useMakingVideosSync";
import { useShownProjects } from "./store/shownProjects";
import { useBoardKeys } from "./components/board/useBoardKeys";
import { usePortsWiring } from "./components/ports/usePortsWiring";
import { UsageModal } from "./components/UsageModal";
import { ScheduledView } from "./components/ScheduledView";
import { Settings } from "./components/Settings";
import { SettingsSubpage, settingsSubpageParent } from "./components/settings/SettingsSubpage";
import { EmptyState, EmptyStateNoProjects } from "./components/EmptyState";
import { ProjectsLoadFailed } from "./components/ProjectsLoadFailed";
import { ProjectsLoadingSkeleton } from "./components/ProjectsLoadingSkeleton";
import { FeedbackModal } from "./components/FeedbackModal";
import { SupportModal } from "./components/support/SupportModal";
import { WeeklyRecapModal } from "./components/recap/WeeklyRecapModal";
import { useWeeklyRecapToast } from "./components/recap/useWeeklyRecapToast";
import { useGithubStarToast } from "./components/useGithubStarToast";
import { NewProjectPicker } from "./components/NewProjectPicker";
import { AddSSHProjectModal } from "./components/AddSSHProjectModal";
import { AddCloneRepoModal } from "./components/AddCloneRepoModal";
import { RemoteFolderPickerHost } from "./components/RemoteFolderPickerHost";
import { PortConflictDialog } from "./components/PortConflictDialog";
import { PairApprovalHost } from "./components/PairApprovalHost";
import { AgentFilesApproval } from "./components/AgentFilesApproval";
import { FloatingCards } from "./components/FloatingCards";
import { QuitGuardHost } from "./components/QuitGuardHost";
import { CloseGuardHost } from "./components/CloseGuardHost";
import { FirstSyncPrompt } from "./components/connections/FirstSyncPrompt";
import { PairRequestDialog } from "./components/connections/PairRequestDialog";
import { FileViewerHost } from "./components/FileViewerHost";
import { InstructionsDialogHost } from "./components/InstructionsDialogHost";
import { VideoSetupModal } from "./components/VideoSetupModal";
import { VideoSettingsModal } from "./components/videoSettings/VideoSettingsModal";
import { TerminalDropOverlayHost } from "./components/terminal/TerminalDropOverlayHost";
import { MiniViewHost } from "./components/miniview/MiniViewHost";
import { AppToaster } from "./components/AppToaster";
import { DictationOverlay } from "./components/dictation/DictationOverlay";
import { DictationShortcut } from "./components/dictation/DictationShortcut";
import { DICTATION_AVAILABLE } from "./hooks/useVoiceDictation";
import { MainTopBar } from "./components/MainTopBar";
import { TabSwitcher } from "./components/TabSwitcher";
import { CommandPaletteHost } from "./components/palette/CommandPaletteHost";
import { useIsFullscreen } from "./hooks/useIsFullscreen";
import { useKeyboardShortcut } from "./hooks/useKeyboardShortcut";
import { PROJECT_JUMP_SHORTCUTS } from "./projectJumpShortcuts";
import { jumpTargets, shownPins } from "./pinnedProjects";
import { useTabSwitcher } from "./hooks/useTabSwitcher";
import { useProjectsSync } from "./hooks/useProjectsSync";
import { useGlobalAgentStatusSync } from "./hooks/useGlobalTerminalStatus";
import { useAgentBanners } from "./hooks/useAgentBanners";
import { watchAutoRead } from "./tts/autoRead";
import { useAgentToasts } from "./hooks/useAgentToasts";
import { useBrowserDownloads } from "./hooks/useBrowserDownloads";
import { watchTodoDay } from "./todoDayNotice";
import { watchTodoRuns } from "./todoRunWatch";
import { useAttentionBadge } from "./hooks/useAttentionBadge";
import { GLOBAL_TERMINALS_KEY } from "./terminals";
import { tabHomeName } from "./components/ProjectNameDisplay";
import { useAppEvents } from "./hooks/useAppEvents";
import { useSshStatusWarnings } from "./hooks/useSshStatusWarnings";
import { useUpdateNote } from "./hooks/useUpdateNote";
import { useActionErrorToasts } from "./hooks/useActionErrorToasts";
import { useProjectWatcher } from "./hooks/useProjectWatcher";
import { useOriginStatusPoller } from "./hooks/useOriginStatusPoller";
import { useKeptTerminals } from "./hooks/useKeptTerminals";
import { useRowFetchLayout } from "./hooks/useSidebarRowLayout";
import { layoutShows } from "./sidebarRowLayout";
import { useRowDetailsPollers } from "./hooks/useRowDetailsPollers";
import { SidebarRowLayoutDialog } from "./components/SidebarRowLayoutDialog";
import { useMergedCopiesPoller } from "./hooks/useMergedCopiesPoller";
import { getSettings, saveSettings, useSettingsStore } from "./store/settings";
import { useAppStore } from "./store/app";
import { useFileViewerStore } from "./store/fileViewer";
import { useResolvedTheme, useSystemThemeSync } from "./theme";
import { onRunInDuplicates } from "./mirror";
import { duplicateBeside } from "./store/sideBySide";
import type { BulkDuplicateOptions } from "./components/BulkDuplicateDialog";
import { usePeerDispatcher } from "./peer/usePeerDispatcher";
import { usePeerAutoSyncToasts } from "./peer/usePeerAutoSyncToasts";
import { usePeerFileSaveNotices } from "./peer/usePeerFileSaveNotices";
import { usePeerRemovedNotices } from "./peer/usePeerRemovedNotices";
import { useAgentFilesServedNotices } from "./peer/useAgentFilesServedNotices";
import { useAnswerVideoToasts } from "./hooks/useAnswerVideoToasts";
import { useCiResultToasts } from "./hooks/useCiResultToasts";
import { usePrMergeWatchEvents } from "./hooks/usePrMergeWatchEvents";
import { useCiFixLoopEvents } from "./hooks/useCiFixLoopEvents";
import { useServiceCrashAlerts } from "./hooks/useServiceCrashAlerts";
import { useCopyCleanupFailures } from "./hooks/useCopyCleanupFailures";
import { useCopyPullFailures } from "./hooks/useCopyPullFailures";
import { useProjectRemoved } from "./hooks/useProjectRemoved";
import { useRemovalFailures } from "./hooks/useRemovalFailures";
import { useAutoCleanupNotice } from "./hooks/useAutoCleanupNotice";
import { useCleanupDoneNotice } from "./hooks/useCleanupDoneNotice";
import { useKeepAwakeHeadsUp } from "./hooks/useKeepAwakeHeadsUp";
import { useQuietHoursOver } from "./hooks/useQuietHoursOver";
import { usePeerState } from "./peer/usePeerState";
import { useSettingsMachine } from "./components/settings/useSettingsMachine";
import { isSettingsView, useTrackSettingsReturn } from "./store/settingsReturn";
import { useShortcutsPageKey } from "./hooks/useShortcutsPageKey";
import { isPeerName, peerSlugOf } from "./peer/markers";
import { publishPeerSnapshot } from "./peer/retainedSessions";
import { AwayProjectPage } from "./components/AwayProjectPage";
import { startSendLaterRunner } from "./sendLater/runner";
import { openTab, startOpenLinks } from "./openLinks";
import { startRevealRequests } from "./revealRequest";
import { startSendRequests } from "./sendRequest";
import { startScreenAskRequests } from "./conversation/screenAskRequests";
import { startTabHistory } from "./tabHistoryRecorder";
import { ClaudeAccountDialogs } from "./components/ClaudeAccountDialogs";
import { SharedTabView } from "./components/share/SharedTabView";
import { AgentProblemReaders } from "./components/AgentProblemReaders";
import { RenameTabDialog } from "./components/RenameTabDialog";
import { TabShareHosts } from "./components/share/TabShareHosts";
import { IgnoredSyncHost } from "./components/ignored/IgnoredSyncHost";
import { MuteProjectHost } from "./components/MuteProjectHost";
import { useIgnoredSyncConflicts } from "./components/ignored/useIgnoredSyncConflicts";

export default function App() {
  const projects = useAppStore((s) => s.projects);
  const projectsLoad = useAppStore((s) => s.projectsLoad);
  const dockInset = useFileViewerStore((s) => s.dockInset);
  const groups = useAppStore((s) => s.groups);
  const sidebarOrder = useAppStore((s) => s.sidebarOrder);
  const selected = useAppStore((s) => s.selected);
  const view = useAppStore((s) => s.view);
  const boardChatOpen = useBoard((s) => s.chat !== null) && view === "board";
  const usageOpen = useAppStore((s) => s.usageOpen);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const visited = useAppStore((s) => s.visited);
  const detached = useAppStore((s) => s.detached);
  const duplicatingNames = useAppStore((s) => s.duplicatingNames);
  const pendingDuplicates = useAppStore((s) => s.pendingDuplicates);
  const selectedTemplate = useAppStore((s) => s.selectedTemplate);
  const theme = useResolvedTheme();
  useSystemThemeSync();
  const checkOrigin = useSettingsStore((s) => s.checkOrigin ?? true);

  const setView = useAppStore((s) => s.setView);
  const navigateSettings = useAppStore((s) => s.navigateSettings);
  const focusProjectTerminal = useAppStore((s) => s.focusProjectTerminal);
  const connectPhone = useAppStore((s) => s.connectPhone);
  const phonePickerOpen = useAppStore((s) => s.addProjectPickerOpen && s.addProjectStart === "phone");
  const setUsageOpen = useAppStore((s) => s.setUsageOpen);
  const setSupportOpen = useAppStore((s) => s.setSupportOpen);
  const setSidebarCollapsed = useAppStore((s) => s.setSidebarCollapsed);
  const selectProject = useAppStore((s) => s.selectProject);
  const openProjectDetailView = useAppStore((s) => s.openProjectDetailView);
  const clearSelection = useAppStore((s) => s.clearSelection);
  const markVisited = useAppStore((s) => s.markVisited);
  const pruneVisitedToProjects = useAppStore((s) => s.pruneVisitedToProjects);
  const startProject = useAppStore((s) => s.startProject);
  const stopProject = useAppStore((s) => s.stopProject);
  const toggleProjectRunning = useAppStore((s) => s.toggleProjectRunning);
  const toggleService = useAppStore((s) => s.toggleService);
  const addProject = useAppStore((s) => s.addProject);
  const bulkDuplicate = useAppStore((s) => s.bulkDuplicate);
  const removeProject = useAppStore((s) => s.removeProject);
  const removeProjectCascade = useAppStore((s) => s.removeProjectCascade);
  const removeProjectFromDisk = useAppStore((s) => s.removeProjectFromDisk);
  const removeProjectsBatch = useAppStore((s) => s.removeProjectsBatch);
  const renameProject = useAppStore((s) => s.renameProject);
  const setWorkStatus = useAppStore((s) => s.setWorkStatus);
  const moveProjectRoot = useAppStore((s) => s.moveProjectRoot);
  const applySidebarLayout = useAppStore((s) => s.applySidebarLayout);
  const reorderDuplicate = useAppStore((s) => s.reorderDuplicate);
  const createGroup = useAppStore((s) => s.createGroup);
  const renameGroup = useAppStore((s) => s.renameGroup);
  const deleteGroup = useAppStore((s) => s.deleteGroup);
  const toggleGroupCollapsed = useAppStore((s) => s.toggleGroupCollapsed);
  const moveProjectToGroup = useAppStore((s) => s.moveProjectToGroup);
  const moveProjectsToGroup = useAppStore((s) => s.moveProjectsToGroup);
  const detachProject = useAppStore((s) => s.detachProject);
  const attachProject = useAppStore((s) => s.attachProject);
  const focusDetachedProject = useAppStore((s) => s.focusDetachedProject);
  const refreshAfterRename = useAppStore((s) => s.refreshAfterRename);

  // A detached project opens in its own window; it shows here only when that
  // window can't be brought forward.
  const handleSelect = async (name: string) => {
    if (detached.has(name) && (await focusDetachedProject(name))) return;
    selectProject(name);
  };

  const isTerminalsView = view === "terminals";
  const isStatsView = view === "stats";
  const isPortsView = view === "ports";
  const isScheduledView = view === "scheduled";
  // Settings and the pages it opens take the project sidebar's place.
  const settingsShown = isSettingsView(view);
  useTrackSettingsReturn(view);
  const selectedProject = projects.find((p) => p.name === selected) || null;
  // Archived projects open for now have a sidebar section of their own.
  const listed = useShownProjects();

  const [globalTerminalsVisited, setGlobalTerminalsVisited] = useState(false);
  useEffect(() => {
    if (isTerminalsView) setGlobalTerminalsVisited(true);
  }, [isTerminalsView]);

  useProjectsSync();
  useProjectArchiveSync();
  useGallerySync();
  useMakingVideosSync();
  useCloseLeftArchived();
  useGlobalAgentStatusSync();
  useAgentToasts();
  useEffect(() => watchAutoRead(), []);
  useBrowserDownloads();
  useAgentBanners();
  useEffect(() => watchTodoRuns(), []);
  useEffect(() => watchTodoDay(), []);
  useAttentionBadge();
  useAppEvents();
  useEffect(() => startSendLaterRunner(), []);
  useEffect(() => startRunAfterRunner(), []);
  useEffect(() => startOpenLinks(), []);
  useEffect(() => startRevealRequests(), []);
  useEffect(() => startSendRequests(), []);
  useEffect(() => startScreenAskRequests(), []);
  useEffect(() => startTabHistory(), []);
  usePeerDispatcher();
  const { state: peerState, loaded: peersLoaded } = usePeerState();
  const settingsMachine = useSettingsMachine(peerState.peers);
  usePeerAutoSyncToasts(peerState.peers);
  usePeerFileSaveNotices();
  usePeerRemovedNotices();
  useAgentFilesServedNotices();
  useKeepAwakeHeadsUp();
  useAutoCleanupNotice();
  useCleanupDoneNotice();
  useQuietHoursOver();
  useCopyCleanupFailures();
  useCopyPullFailures();
  useRemovalFailures();
  useProjectRemoved();
  useCiResultToasts();
  useAnswerVideoToasts();
  usePrMergeWatchEvents();
  useCiFixLoopEvents();
  useServiceCrashAlerts();
  useIgnoredSyncConflicts();
  useSshStatusWarnings();
  useUpdateNote();
  useActionErrorToasts();
  useWeeklyRecapToast();
  useGithubStarToast();
  const isFullscreen = useIsFullscreen();

  // Terminal sessions on a dropped peer are kept alive so the reconnect can resume
  // their streams; the retention policy needs to tell a peer that is merely
  // unreachable from one that was unpaired, and this is the window's single
  // subscription to that state.
  useEffect(() => {
    publishPeerSnapshot(peerState.peers);
  }, [peerState.peers]);

  // A selected remote project whose peer dropped: keep the selection and show a
  // banner in its place; both the row and detail return on reconnect. A peer no
  // longer paired here won't return, so it gets no banner.
  const selectedPeer =
    selected != null && isPeerName(selected) && !selectedProject
      ? peerState.peers.find((p) => p.slug === peerSlugOf(selected))
      : undefined;
  const selectedPeerGone =
    selected != null &&
    isPeerName(selected) &&
    !selectedProject &&
    (!peersLoaded || selectedPeer !== undefined);

  // A mirror (detached) window can trigger run-in-duplicates but can't create
  // the copies itself — they mount and auto-run in this main window's store.
  useEffect(
    () =>
      onRunInDuplicates((p) =>
        duplicateBeside(p.project, p.count, p.opts as unknown as BulkDuplicateOptions),
      ),
    [],
  );

  useKeyboardShortcut({ key: "b", meta: true, shift: false }, () => {
    setSidebarCollapsed((v) => !v);
  }, !settingsShown);
  usePortsWiring();
  useBoardKeys();
  useShortcutsPageKey();

  const projectNames = useMemo(() => listed.map((p) => p.name), [listed]);
  useKeyboardShortcut(PROJECT_JUMP_SHORTCUTS, (_e, matched) => {
    const pins = shownPins(useSettingsStore.getState().pinnedProjects, new Set(projectNames));
    const name = jumpTargets(pins, projectNames)[Number(matched.key) - 1];
    if (name) void handleSelect(name);
  });
  const switcher = useTabSwitcher({
    projectNames,
    onCommit: (visit) => openTab(visit.project, tabHomeName(visit.project, useAppStore.getState().projects), visit.key),
  });

  // Drop a stale saved selection if the project was deleted while lpm was
  // closed, but only once projects has actually loaded — otherwise the
  // empty initial array would clear a valid selection on every boot.
  useEffect(() => {
    // A peer project that vanished on disconnect keeps its selection (a banner
    // stands in until reconnect); only clear a genuinely removed local project.
    if (
      selected &&
      !isPeerName(selected) &&
      projects.length > 0 &&
      !projects.some((p) => p.name === selected)
    ) {
      clearSelection();
    }
  }, [projects, selected, clearSelection]);

  useEffect(() => {
    const next = selected ?? undefined;
    if (getSettings().lastSelectedProject !== next) {
      saveSettings({ lastSelectedProject: next });
    }
  }, [selected]);

  useProjectWatcher(view === "projects" ? selectedProject?.root : null);
  useOriginStatusPoller(projects, checkOrigin);
  useRowDetailsPollers(projects);
  // Connected computers are told of these agents whatever this one's rows show.
  useKeptTerminals(projects, layoutShows(useRowFetchLayout(), "agents") || peerState.host.devices.length > 0);
  useMergedCopiesPoller(projects, checkOrigin);

  useEffect(() => {
    if (selected) markVisited(selected);
  }, [selected, markVisited]);

  useEffect(() => {
    // Wait for projects to actually load before pruning — otherwise the
    // empty initial array would wipe any freshly-marked visited entry
    // (e.g., the project just auto-selected on cold boot), causing the
    // next switch-away to unmount it and drop its terminal tree.
    if (projects.length > 0) pruneVisitedToProjects();
  }, [projects, pruneVisitedToProjects]);

  // The main window owns every project's terminals, so a detached project stays
  // mounted here (its detached window is a mirror that adopts these live PTYs).
  // Detached projects are always kept mounted — even when not selected — so the
  // owner exists for the mirror to attach to (e.g. a window restored at launch).
  const visitedProjects = projects.filter(
    (p) => detached.has(p.name) || p.name === selected || visited.has(p.name),
  );

  return (
    <div className="flex h-screen" style={{ paddingRight: dockInset }}>
      <AppToaster theme={theme} dockInset={dockInset} />
      <DictationOverlay />
      <RunAfterArmDialog />
      {DICTATION_AVAILABLE && <DictationShortcut />}
      <ClaudeAccountDialogs />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          projects={listed}
          groups={groups}
          sidebarOrder={sidebarOrder}
          selected={view === "projects" ? selected : null}
          collapsed={sidebarCollapsed || settingsShown}
          onCollapsedChange={setSidebarCollapsed}
          onSelect={handleSelect}
          onOpenProjectView={openProjectDetailView}
          onToggle={toggleProjectRunning}
          onTerminals={() => setView("terminals")}
          onTerminalTab={(id) => focusProjectTerminal(GLOBAL_TERMINALS_KEY, id)}
          onStats={() => setView("stats")}
          onUsage={() => setUsageOpen(true)}
          onScheduled={() => setView("scheduled")}
          onMobile={connectPhone}
          onFeedback={() => setSupportOpen(true)}
          onSettings={() => setView("settings")}
          onAddProject={addProject}
          onBulkDuplicate={bulkDuplicate}
          onRemoveProject={removeProject}
          onRemoveProjectCascade={removeProjectCascade}
          onRemoveProjectFromDisk={removeProjectFromDisk}
          onRemoveProjectsBatch={removeProjectsBatch}
          onRenameProject={renameProject}
          onSetWorkStatus={setWorkStatus}
          onMoveProjectRoot={moveProjectRoot}
          onApplySidebarLayout={applySidebarLayout}
          onReorderDuplicate={reorderDuplicate}
          onCreateGroup={createGroup}
          onRenameGroup={renameGroup}
          onDeleteGroup={deleteGroup}
          onToggleGroupCollapsed={toggleGroupCollapsed}
          onMoveProjectToGroup={moveProjectToGroup}
          onMoveProjectsToGroup={moveProjectsToGroup}
          onDetachProject={detachProject}
          onAttachProject={attachProject}
          detached={detached}
          showTerminals={isTerminalsView}
          showStats={isStatsView}
          showUsage={usageOpen}
          showMobile={phonePickerOpen}
          showScheduled={isScheduledView}
          showSettings={settingsShown}
          duplicatingNames={duplicatingNames}
          pendingDuplicates={pendingDuplicates}
        />
        <main className="flex flex-1 flex-col overflow-hidden bg-[var(--bg-primary)] px-6 pb-6">
          <MainTopBar
            sidebarCollapsed={sidebarCollapsed && !settingsShown}
            isFullscreen={isFullscreen}
            onExpand={() => setSidebarCollapsed(false)}
          />
          {globalTerminalsVisited && (
            <div
              className={
                isTerminalsView ? "flex min-h-0 flex-1 flex-col" : "hidden"
              }
            >
              <GlobalTerminalsView
                visible={isTerminalsView}
                sidebarCollapsed={sidebarCollapsed}
              />
            </div>
          )}
          {settingsShown && (
            <Settings
              onNavigate={navigateSettings}
              subpage={
                settingsSubpageParent(view) && (
                  <SettingsSubpage
                    view={view}
                    machine={settingsMachine}
                    template={selectedTemplate}
                    onNavigate={navigateSettings}
                  />
                )
              }
            />
          )}
          {isStatsView && <StatsView />}
          {isPortsView && <PortsView />}
          {view === "archive" && <ArchiveView />}
          {view === "disk" && <DiskView />}
          {view === "lessons" && <LessonsView />}
          {view === "gallery" && <GalleryPage home={null} shown />}
          {view === "todos" && <TodosView />}
          {isScheduledView && <ScheduledView />}
          {view === "shared" && <SharedTabView />}
          {view === "board" && <BoardView />}
          {view === "projects" && selectedProject?.archived && <ArchivedProjectBar project={selectedProject} />}
          <ProjectColumns
            mounted={visitedProjects}
            showing={view === "projects"}
            modal={boardChatOpen}
            selected={selected}
            sidebarCollapsed={sidebarCollapsed}
            onStart={startProject}
            onToggleService={toggleService}
            onStop={stopProject}
            onRefresh={refreshAfterRename}
          />
          {view === "projects" && selectedPeerGone && <AwayProjectPage project={selected} peer={selectedPeer} />}
          {view === "projects" && !selectedProject && !selectedPeerGone && projects.length === 0 && (
            projectsLoad === "loaded" ? <EmptyStateNoProjects /> : projectsLoad === "failed" ? <ProjectsLoadFailed /> : <ProjectsLoadingSkeleton />
          )}
          {view === "projects" && !selectedProject && !selectedPeerGone && projects.length > 0 && (
            <EmptyState />
          )}
        </main>
      </div>
      <UsageModal open={usageOpen} onClose={() => setUsageOpen(false)} />
      <FeedbackModal />
      <SupportModal />
      <WeeklyRecapModal />
      <NewProjectPicker />
      <AddSSHProjectModal />
      <AddCloneRepoModal />
      <RemoteFolderPickerHost />
      <PortConflictDialog />
      <ArchiveProjectDialog />
      <SidebarRowLayoutDialog />
      <PairApprovalHost />
      <AgentFilesApproval />
      <FloatingCards />
      <QuitGuardHost />
      <CloseGuardHost />
      <PairRequestDialog />
      <FirstSyncPrompt peers={peerState.peers} />
      <TabShareHosts />
      <RenameTabDialog />
      <AgentProblemReaders />
      <FileViewerHost />
      <InstructionsDialogHost />
      <VideoSettingsModal />
      <VideoSetupModal />
      <IgnoredSyncHost />
      <MuteProjectHost />
      <TerminalDropOverlayHost />
      <MiniViewHost />
      <CommandPaletteHost peers={peerState.peers} />
      <TabSwitcher
        active={switcher.active}
        list={switcher.list}
        index={switcher.index}
        peers={peerState.peers}
      />
    </div>
  );
}
