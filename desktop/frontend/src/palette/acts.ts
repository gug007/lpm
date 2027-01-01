import { KeepAwakeSet } from "../../bridge/commands";
import { BrowserOpenURL } from "../../bridge/runtime";
import type { AgentSessionSummary } from "../agentSessions";
import { showBoard } from "../boardChat";
import { checkForUpdates } from "../checkForUpdates";
import { pullBranch } from "../gitPull";
import { pullAndPush, pushBranch } from "../gitPushErrors";
import { openDiskSettings } from "../openDiskSettings";
import { toast } from "../notifications/toast";
import { openLessonsView } from "../components/lessons/lessonLinks";
import { revealSettingsRow } from "../components/settings/revealSettingsRow";
import { revealTerminal } from "../revealTerminal";
import { openPortInLpm, portTabLabel } from "../portLinks";
import { showService } from "../showService";
import { useAppStore, type ProjectDetailTarget, type SettingsTab, type View } from "../store/app";
import { useCommandsOpen } from "../store/commandsOpen";
import { useDuplicateRequest } from "../store/duplicateRequest";
import { useGitRequest } from "../store/gitRequest";
import { seedLaunchpad } from "../store/launchpadSeed";
import { usePalette } from "../store/palette";
import { useProjectArchiveStore } from "../store/projectArchive";
import { useTabShares } from "../store/tabShares";
import { openTodosView } from "../store/todos";
import { GLOBAL_TERMINALS_KEY } from "../terminals";
import type { ActionActs } from "./sources/actions";
import type { ArchivedActs } from "./sources/archived";
import type { AwakeActs } from "./sources/awake";
import type { ChatActs } from "./sources/chats";
import type { CommandActs } from "./sources/commands";
import type { FileActs } from "./sources/files";
import type { GitActs } from "./sources/git";
import type { ProjectActs } from "./sources/projects";
import type { ServiceActs } from "./sources/services";
import type { SettingActs } from "./sources/settings";
import type { SkillActs } from "./sources/skills";
import type { TabActs } from "./sources/tabs";
import type { TerminalActs } from "./sources/terminals";
import type { TodoActs } from "./sources/todos";

// What each palette row does, through the same store calls the sidebar, its
// menus and Settings make.

const app = () => useAppStore.getState();

// A project open in its own window comes forward there instead.
async function openProject(name: string): Promise<void> {
  const { detached, focusDetachedProject, selectProject } = app();
  if (detached.has(name) && (await focusDetachedProject(name))) return;
  selectProject(name);
}

export const projectActs: ProjectActs = {
  open: (name) => void openProject(name),
  toggle: (name) => void app().toggleProjectRunning(name),
};

export const archivedActs: ArchivedActs = {
  open: (name) => void app().openArchived(name),
  unarchive: (name, label) => void useProjectArchiveStore.getState().unarchive([{ name, label }]),
};

export const tabActs: TabActs = {
  reveal: (project, id) =>
    project === GLOBAL_TERMINALS_KEY ? app().focusProjectTerminal(project, id) : void revealTerminal(project, id),
  openProject: (project) => void openProject(project),
};

export const terminalActs: TerminalActs = {
  openIn: (project) => {
    if (project === GLOBAL_TERMINALS_KEY) app().setView("terminals");
    else void openProject(project);
    usePalette.getState().ask({ kind: "terminal", project });
  },
};

export const serviceActs: ServiceActs = {
  show: showService,
  start: (project, service) => {
    void app()
      .toggleService(project, service)
      .then(() => showService(project, service));
  },
  restart: (project, service) => void app().restartService(project, service),
  stop: (project, service) => void app().stopService(project, service),
  openPage: (project, service, port) => openPortInLpm(project, port, { label: portTabLabel(port, service) }),
};

export const actionActs: ActionActs = {
  run: (project, action) => app().triggerRemoteAction(project, action),
};

export const gitActs: GitActs = {
  commit: ({ name, root }) => useGitRequest.getState().ask({ name, path: root, kind: "commit" }),
  switchBranch: ({ name, root }) => useGitRequest.getState().ask({ name, path: root, kind: "switch" }),
  push: ({ label, root }, { branch, ahead }) => void pushBranch(root, label, branch, ahead),
  pull: ({ label, root }, { branch, behind }) => void pullBranch(root, label, branch, behind),
  sync: ({ root }, { branch }) => void pullAndPush(root, branch),
  openPr: (pr) => BrowserOpenURL(pr.url),
  createPr: ({ name, root }) => useGitRequest.getState().ask({ name, path: root, kind: "pr" }),
  pulls: ({ name }) => app().openProjectDetailView(name, "pulls"),
};

export const skillActs: SkillActs = {
  use: (project, name) => {
    app().selectProject(project);
    seedLaunchpad(project, "", `/${name} `);
  },
  edit: (project) => {
    app().selectProject(project);
    useCommandsOpen.getState().request(project);
  },
};

export const todoActs: TodoActs = {
  open: (id) => openTodosView(id),
};

export const settingActs: SettingActs = {
  row: (tab: SettingsTab, id: string) => {
    app().openSettingsTab(tab);
    revealSettingsRow(id);
  },
  view: (view: View) => (view === "disk" ? openDiskSettings("", app().view === "settings") : app().setView(view)),
};

export const commandActs: CommandActs = {
  view: (view) => app().setView(view),
  settingsTab: (tab) => app().openSettingsTab(tab),
  todos: () => openTodosView(),
  usage: () => app().setUsageOpen(true),
  addProject: () => app().addProject(),
  connectPhone: () => app().connectPhone(),
  lessons: openLessonsView,
  feedback: () => app().setSupportOpen(true),
  toggleSidebar: () => app().setSidebarCollapsed((v) => !v),
  board: () => showBoard(),
  projectView: (project: string, target: ProjectDetailTarget) => app().openProjectDetailView(project, target),
  skillsTab: (project, view) => {
    app().selectProject(project);
    useCommandsOpen.getState().request(project, undefined, view);
  },
  resumeSession: (project) => usePalette.getState().ask({ kind: "resume", project }),
  duplicate: (project, mode) => useDuplicateRequest.getState().ask(project, mode),
  joinSharedTab: () => useTabShares.getState().openJoinDialog(),
  shareTab: (project, terminalId, label) => useTabShares.getState().openShareDialog({ terminalId, project, label }),
  checkUpdates: () => void checkForUpdates(),
};

export const awakeActs: AwakeActs = {
  set: (mode, minutes) => {
    KeepAwakeSet(mode, minutes).catch((err: unknown) => toast.error(String(err)));
  },
};

export const fileActs: FileActs = {
  open: (project, path, line, col) =>
    usePalette.getState().ask({ kind: "files", project, ask: { kind: "open", path, line, col } }),
  showAll: (project, query) => usePalette.getState().ask({ kind: "files", project, ask: { kind: "filter", query } }),
};

export const chatActs: ChatActs = {
  open: (project: string, session: AgentSessionSummary, query: string) => {
    app().selectProject(project);
    usePalette.getState().ask({ kind: "chat", project, session, query });
  },
};
