import { useEffect } from "react";
import { ClaudeAccountDialogs } from "./components/ClaudeAccountDialogs";
import { RunAfterArmDialog } from "./components/RunAfterArmDialog";
import { AppToaster } from "./components/AppToaster";
import { DictationOverlay } from "./components/dictation/DictationOverlay";
import { DictationShortcut } from "./components/dictation/DictationShortcut";
import { DICTATION_AVAILABLE } from "./hooks/useVoiceDictation";
import { Sidebar } from "./components/Sidebar";
import { ProjectDetail } from "./components/ProjectDetail";
import { findParentProject, projectDisplayName } from "./components/ProjectNameDisplay";
import { PortConflictDialog } from "./components/PortConflictDialog";
import { ArchiveProjectDialog } from "./components/archive/ArchiveProjectDialog";
import { CloseGuardHost } from "./components/CloseGuardHost";
import { useProjectRemoved } from "./hooks/useProjectRemoved";
import { useProjectArchiveSync } from "./hooks/useProjectArchiveSync";
import { FileViewerHost } from "./components/FileViewerHost";
import { InstructionsDialogHost } from "./components/InstructionsDialogHost";
import { VideoSetupModal } from "./components/VideoSetupModal";
import { VideoSettingsModal } from "./components/videoSettings/VideoSettingsModal";
import { IgnoredSyncHost } from "./components/ignored/IgnoredSyncHost";
import { ShareTabPopover } from "./components/share/ShareTabPopover";
import { TerminalDropOverlayHost } from "./components/terminal/TerminalDropOverlayHost";
import { MainTopBar } from "./components/MainTopBar";
import { useProjectsSync } from "./hooks/useProjectsSync";
import { useAgentBanners } from "./hooks/useAgentBanners";
import { useAmbientAppEvents } from "./hooks/useAppEvents";
import { useGlobalAgentStatusSync } from "./hooks/useGlobalTerminalStatus";
import { useKeptTerminals } from "./hooks/useKeptTerminals";
import { useRowFetchLayout } from "./hooks/useSidebarRowLayout";
import { layoutShows } from "./sidebarRowLayout";
import { useProjectWatcher } from "./hooks/useProjectWatcher";
import { useKeyboardShortcut } from "./hooks/useKeyboardShortcut";
import { useIsFullscreen } from "./hooks/useIsFullscreen";
import { useAppStore } from "./store/app";
import { useShownProjects } from "./store/shownProjects";
import { useStartCheck } from "./store/startCheck";
import { useTerminalTitles } from "./store/terminalTitles";
import { useReportTerminalInUse } from "./hooks/useReportTerminalInUse";
import { useFileViewerStore } from "./store/fileViewer";
import { useResolvedTheme, useSystemThemeSync } from "./theme";
import { FocusMainWindow } from "../bridge/commands";
import { focusMainTerminal, onFocusDetachedTerminal } from "./windowFocus";
import { GLOBAL_TERMINALS_KEY } from "./terminals";

interface DetachedAppProps {
  projectName: string;
}

export function DetachedApp({ projectName }: DetachedAppProps) {
  const projects = useAppStore((s) => s.projects);
  const dockInset = useFileViewerStore((s) => s.dockInset);
  const groups = useAppStore((s) => s.groups);
  const sidebarOrder = useAppStore((s) => s.sidebarOrder);
  const detached = useAppStore((s) => s.detached);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const duplicatingNames = useAppStore((s) => s.duplicatingNames);
  const pendingDuplicates = useAppStore((s) => s.pendingDuplicates);
  const shown = useShownProjects();
  const theme = useResolvedTheme();
  useSystemThemeSync();

  const setSidebarCollapsed = useAppStore((s) => s.setSidebarCollapsed);
  const startProject = useAppStore((s) => s.startProject);
  const stopProject = useAppStore((s) => s.stopProject);
  const toggleService = useAppStore((s) => s.toggleService);
  const toggleProjectRunning = useAppStore((s) => s.toggleProjectRunning);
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
  const focusProjectTerminal = useAppStore((s) => s.focusProjectTerminal);
  const refreshAfterRename = useAppStore((s) => s.refreshAfterRename);

  useProjectsSync({ mode: "detached" });
  useProjectArchiveSync();
  useProjectRemoved();
  useGlobalAgentStatusSync();
  useAmbientAppEvents();
  useAgentBanners(projectName);
  const onScreenTab = useTerminalTitles((s) => s.onScreenByProject[projectName] ?? null);
  useReportTerminalInUse(projectName, onScreenTab);

  useEffect(
    () => onFocusDetachedTerminal(projectName, (id) => focusProjectTerminal(projectName, id)),
    [projectName, focusProjectTerminal],
  );

  useEffect(() => useStartCheck.setState({ windowProject: projectName }), [projectName]);

  const project = projects.find((p) => p.name === projectName);
  useProjectWatcher(project?.root);
  useKeptTerminals(projects, layoutShows(useRowFetchLayout(), "agents"));

  const parentProject = findParentProject(project, projects);

  useEffect(() => {
    if (project) document.title = projectDisplayName(project, parentProject);
  }, [project, parentProject]);

  useKeyboardShortcut({ key: "b", meta: true, shift: false }, () =>
    setSidebarCollapsed((v) => !v),
  );
  const isFullscreen = useIsFullscreen();

  const handleSelect = async (name: string) => {
    if (detached.has(name)) {
      await focusDetachedProject(name);
      return;
    }
    await FocusMainWindow(name);
  };

  if (!project) {
    return (
      <div className="flex h-screen flex-col bg-[var(--bg-primary)]">
        <div className="app-drag absolute inset-x-0 top-0 h-10 native-chrome:hidden" />
      </div>
    );
  }

  return (
    <div className="flex h-screen" style={{ paddingRight: dockInset }}>
      <AppToaster theme={theme} dockInset={dockInset} />
      <DictationOverlay />
      <RunAfterArmDialog />
      <ClaudeAccountDialogs />
      {DICTATION_AVAILABLE && <DictationShortcut />}
      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          projects={shown}
          groups={groups}
          sidebarOrder={sidebarOrder}
          selected={projectName}
          collapsed={sidebarCollapsed}
          onCollapsedChange={setSidebarCollapsed}
          onSelect={handleSelect}
          onOpenProjectView={(name) => void handleSelect(name)}
          onToggle={toggleProjectRunning}
          onTerminals={() => FocusMainWindow(undefined, "terminals")}
          onTerminalTab={(id) => focusMainTerminal(GLOBAL_TERMINALS_KEY, id)}
          onStats={() => FocusMainWindow(undefined, "stats")}
          onUsage={() => FocusMainWindow(undefined, "usage")}
          onScheduled={() => FocusMainWindow(undefined, "scheduled")}
          onMobile={() => FocusMainWindow(undefined, "mobile")}
          onFeedback={() => FocusMainWindow(undefined, "support")}
          onSettings={() => FocusMainWindow(undefined, "settings")}
          onAddProject={() => FocusMainWindow(undefined, undefined, true)}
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
          detachedSelf={projectName}
          showTerminals={false}
          showStats={false}
          showUsage={false}
          showMobile={false}
          showScheduled={false}
          showSettings={false}
          duplicatingNames={duplicatingNames}
          pendingDuplicates={pendingDuplicates}
        />
        <main className="flex flex-1 flex-col overflow-hidden bg-[var(--bg-primary)] px-6 pb-6">
          <MainTopBar
            sidebarCollapsed={sidebarCollapsed}
            isFullscreen={isFullscreen}
            onExpand={() => setSidebarCollapsed(false)}
          />
          <div className="flex min-h-0 flex-1 flex-col">
            <ProjectDetail
              project={project}
              sidebarCollapsed={sidebarCollapsed}
              onStart={startProject}
              onToggleService={toggleService}
              onStop={stopProject}
              onRefresh={refreshAfterRename}
            />
          </div>
        </main>
      </div>
      <PortConflictDialog />
      <ArchiveProjectDialog />
      <CloseGuardHost />
      <FileViewerHost />
      <InstructionsDialogHost />
      <VideoSettingsModal />
      <VideoSetupModal />
      <IgnoredSyncHost />
      <TerminalDropOverlayHost />
      <ShareTabPopover />
    </div>
  );
}
