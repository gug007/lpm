import { create, type StoreApi } from "zustand";
import { type AdoptedTabOpts, type TerminalInstance } from "../paneTree";
import { toast } from "../notifications/toast";
import YAML from "yaml";
import {
  isDuplicate,
  type ActionInfo,
  type ActionsLayout,
  type DuplicateMode,
  type GeneratorRunSpec,
  type PendingDuplicate,
  type ProjectGroup,
  type ProjectInfo,
  type SpawnTask,
} from "../types";
import { nextWorkStatus, type WorkStatusInput } from "../workStatus";
import { NO_SETTINGS_SEARCH, type SettingsSearchState } from "./settingsSearch";
import type { IssueStart } from "../issues";
import { pullError, type ProjectPull } from "../pulls";
import { isSetupFailure } from "../copyScripts";
import {
  askedEarlier,
  CANCELED_TOAST_MS,
  copyIsThere,
  nameOnceMade,
  ensureTakesStart,
  forgetAsked,
  makeOthersLabel,
  rememberAsked,
  requestFrom,
  stoppedToast,
} from "./copiesLeft";
import {
  AttachProject,
  BrowseFolder,
  CheckPortConflicts,
  CheckPortConflictsForServices,
  CreateProject,
  CreateProjectFromClone,
  CreateSSHProject,
  DetachProject,
  DuplicateProject,
  DuplicateStatus,
  CheckOutPullRequest,
  DuplicateOntoPullRequest,
  DuplicateWorktreeProject,
  FocusDetachedWindow,
  ListDetachedProjects,
  ListProjects,
  ListTemplates,
  MoveProjectRoot,
  PeerState,
  RemoveProject,
  RemoveProjectCascade,
  ResolvePortConflict,
  SetProjectAbout,
  SetProjectLabel,
  SetWorkStatus,
  StartCloneProject,
  StartDuplicateProject,
  StartCheckOutPullRequest,
  StartDuplicateOntoPullRequest,
  StartDuplicateWorktreeProject,
  StartProject,
  StartProjectWithServices,
  GetProject,
  StopProject,
  ToggleProjectService,
  RestartProjectService,
  StopProjectService,
  StopRestartingService,
  TrashProject,
} from "../../bridge/commands";
import { EventsOn } from "../../bridge/runtime";
import type { main } from "../../bridge/models";
import { reportError } from "../diagnostics";
import { getSettings, loadSettings, saveSettings } from "./settings";
import { loadGroups, saveGroups, type GroupsConfig } from "./groups";
import {
  type SidebarLayout,
  addGroup as addGroupToLayout,
  removeGroup as removeGroupFromLayout,
  renameGroup as renameGroupInLayout,
  setGroupCollapsed,
  moveIntoGroup,
  moveOutOfGroup,
  membershipMap,
  flattenForProjectOrder,
  expandRemovalSet,
  topLevelIndexOfProject,
  projectAnchorIndex,
  dupInsertIndex,
  reconcile,
  layoutsEqual,
  groupByName,
} from "../components/sidebarLayout";
import { mergeWithDisk } from "../components/sidebarMerge";
import {
  GLOBAL_TERMINALS_KEY,
  appendPersistedTab,
  removePersistedTabById,
} from "../terminals";
import { peerLacks } from "../peer/lacks";
import { isPeerName, peerSlugOf, prefixName, prefixRoot } from "../peer/markers";
import { rememberProjectTabs } from "../peer/projectTabs";
import type { SshTarget } from "../peer/sshTarget";
import { fileCopiesOnHosts } from "../peer/useHostFolders";
import { listedProjects } from "./openedArchive";
import { removeProject, removeProjects } from "./projectRemoval";
import {
  adoptedProject,
  adoptionNotice,
  detectionNotice,
  folderBaseName,
  serviceNames,
  type AdoptedProject,
} from "./adoptProject";
import { buildActionsModel, sortByPosition } from "../actionsLayoutModel";
import {
  type LayoutUpdates,
  applyActionUpdates,
  applyZoneUpdates,
  buildLayoutUpdates,
  patchLayoutDoc,
} from "../actionsLayoutUpdates";
import { editProjectDoc, editProjectGlobalDoc, editRepoDoc } from "../yamlQueue";
import { type StructuralContext, applyOpToDoc, dropPlacementNote } from "../actionsStructural";
import { menuChildOrderFor } from "../actionTree";
import { applyMove } from "../components/actionsDndLayout";
import type { StructuralOp } from "../actionsGesture";
import type { ActionLevel } from "../actionLevels";
import { projectStartProfile } from "../projectStartProfile";
import { liveServices } from "../serviceExit";
import { holdStart, missingBeforeStart } from "../startCheck";
import { useStartCheck } from "./startCheck";
import type { RemoteTabRequest } from "../remoteAgentTabs";
import { displayNameForProjectName } from "../components/ProjectNameDisplay";
import { isSupportTerminal } from "../support/supportChatStore";
import { deferRefresh, holdRefresh, refreshHeld } from "./refreshHold";
import { MACHINE } from "../machineWords";
import { runsOnClick } from "../popup/appTab";

export type ProjectDetailTarget = "config" | "notes" | "ai" | "gallery" | "sites" | "memory" | "automations";

export type RemoteTerminalOp =
  | "close"
  | "rename"
  | "pin"
  | "reorder"
  | "title"
  | "restart"
  | "fork"
  | "forkCopy"
  | "closeOthers"
  | "closeIdle"
  | "closeWhenDone"
  | "closeOthersWhenDone"
  | "keepOpen"
  | "copyAnswer"
  | "account"
  | "model"
  | "move"
  | "continueIn"
  | "continueOn";

export type View =
  | "projects"
  | "board"
  | "todos"
  | "terminals"
  | "stats"
  | "ports"
  | "archive"
  | "disk"
  | "lessons"
  | "gallery"
  | "scheduled"
  | "shared"
  | "settings"
  | "global-config"
  | "claude-statusline"
  | "codex-statusline"
  | "commit-instructions"
  | "pr-instructions"
  | "branch-instructions"
  | "template";

export type SettingsTab =
  | "general"
  | "notifications"
  | "mail"
  | "terminal"
  | "shortcuts"
  | "tts"
  | "agents"
  | "accounts"
  | "generate"
  | "git"
  | "templates"
  | "backup"
  | "mobile"
  | "connections";

export interface SSHProjectParams {
  name: string;
  host: string;
  user: string;
  port: number;
  key: string;
  dir: string;
}

export interface CloneProjectParams {
  name: string;
  url: string;
  branch: string;
  destParent: string;
  cloneId?: string;
}

export interface PortConflictPrompt {
  title: string;
  conflicts: main.PortConflictInfo[];
  projectName: string;
  // Checks the ports again, for a start that can go another way (a copy moved
  // onto ports of its own).
  recheck?: () => Promise<main.PortConflictInfo[]>;
}

interface AppState {
  projects: ProjectInfo[];
  // Whether `projects` has been read yet: "loading" until the first listing
  // lands, "failed" when it couldn't be read before anything was shown.
  projectsLoad: "loading" | "loaded" | "failed";
  templates: main.TemplateInfo[];

  // Sidebar folders. `sidebarOrder` is the interleaved top-level order (loose
  // project names + "group:<id>" tokens); `groups` holds the folder defs.
  groups: ProjectGroup[];
  sidebarOrder: string[];
  // Whether the folders have been read from disk. Until then the layout here
  // holds none, and saving it would take every project out of its folder.
  foldersRead: boolean;

  selected: string | null;
  selectedTemplate: string | null;
  view: View;
  settingsTab: SettingsTab;
  // The connected machine whose settings the Settings view shows, by slug; null
  // for this one's.
  settingsMachine: string | null;
  settingsSearch: SettingsSearchState;
  sidebarCollapsed: boolean;
  feedbackOpen: boolean;
  // What the feedback window opens with, carried over from the support chat.
  feedbackSeed: string;
  supportOpen: boolean;
  // The Usage dashboard is an overlay, not a main-area view — a detached window
  // can request it via FocusMainWindow("usage"), so it lives in the store.
  usageOpen: boolean;
  visited: Set<string>;
  // Recently selected projects, newest first, for the send-to-terminal
  // picker. Session-only; not persisted.
  mruProjects: string[];
  // Source names with a duplication in flight. A multiset (repeats allowed) so
  // several copies of the same source can run at once and each finishing only
  // clears its own entry. Duplications never block one another.
  duplicatingNames: string[];
  // One entry per copy still to be created, in creation order; each leaves as
  // its copy enters the project list.
  pendingDuplicates: PendingDuplicate[];
  // Being deleted: off every list (see projectRemoval).
  removingNames: Set<string>;
  // Folders going with everything inside them.
  removingGroups: Set<string>;
  // Per-project queue of tasks (actions or ad-hoc commands) to auto-run once
  // the project's detail mounts. Seeded by "Bulk Duplicate" (fan work across
  // every new copy) and by the CLI / mobile `run` relay. `nonce` is monotonic
  // so an already-mounted detail re-fires on a fresh queue instead of latching
  // once per mount.
  spawnTasks: Record<string, { tasks: SpawnTask[]; nonce: number }>;
  addProjectPickerOpen: boolean;
  // Non-null when the add-project flow targets a remote Mac (peer). The whole
  // flow — picker, clone modal, folder browser — reads this to route creation to
  // the peer instead of the local machine. `connected` when the flow itself just
  // paired it, so the picker can say so.
  addProjectTarget: { slug: string; alias: string; connected?: boolean } | null;
  // Where the picker opens: "linux-host" goes straight to setting up a server
  // as a Linux host (from the SSH project form's hint), "computer" to pairing
  // another computer (from the first-launch screen), "phone" to lpm Link (from
  // the sidebar's Mobile app), "server" to the servers paired here (from a
  // server that isn't answering), null to its first screen.
  addProjectStart: "linux-host" | "computer" | "phone" | "server" | null;
  remoteFolderPickerOpen: boolean;
  sshModalOpen: boolean;
  // The server the SSH project form opens with.
  sshPrefill: SshTarget | null;
  addingSSHProject: boolean;
  cloneModalOpen: boolean;
  addingCloneProject: boolean;
  portConflict: PortConflictPrompt | null;
  resolvingPortConflict: boolean;
  detached: Set<string>;

  setView: (view: View) => void;
  navigateSettings: (view: View) => void;
  setSettingsTab: (tab: SettingsTab) => void;
  openSettingsTab: (tab: SettingsTab) => void;
  setSettingsMachine: (slug: string | null) => void;
  setSettingsSearch: (search: SettingsSearchState) => void;
  openMachineSettings: (slug: string) => void;
  setSidebarCollapsed: (next: boolean | ((prev: boolean) => boolean)) => void;
  setFeedbackOpen: (open: boolean) => void;
  openFeedbackWith: (text: string) => void;
  setSupportOpen: (open: boolean) => void;
  setUsageOpen: (open: boolean) => void;

  selectProject: (name: string) => void;
  clearSelection: () => void;

  markVisited: (name: string) => void;
  pruneVisitedToProjects: () => void;

  refreshProjects: () => Promise<void>;
  // The archived project open in this window, until something else is shown.
  openedArchive: string | null;
  openArchived: (name: string) => Promise<void>;
  closeArchived: (name: string) => Promise<void>;
  refreshTemplates: () => Promise<void>;
  selectTemplate: (name: string) => void;

  // Waits, and says what's missing above the project, when the services can't
  // run yet. `unchecked` starts it as it is: a restart, an agent, Start anyway.
  startProject: (name: string, profile: string, unchecked?: boolean) => Promise<void>;
  stopProject: (name: string) => Promise<void>;
  restartProject: (name: string, profile: string) => Promise<void>;
  toggleProjectRunning: (name: string) => Promise<void>;
  toggleService: (name: string, service: string) => Promise<void>;
  restartService: (name: string, service: string) => Promise<void>;
  stopService: (name: string, service: string) => Promise<void>;
  stopRestartingService: (name: string, service: string) => Promise<void>;
  cancelPortConflict: () => void;
  confirmPortConflict: () => Promise<void>;
  // `projectName` is the project being started: its Mac is the one whose port
  // gets freed, which for another Mac's project isn't this one.
  triggerPortConflictPrompt: (
    title: string,
    conflicts: main.PortConflictInfo[],
    projectName: string,
    recheck?: PortConflictPrompt["recheck"],
  ) => Promise<boolean>;
  resolvePortConflicts: (
    title: string,
    conflicts: main.PortConflictInfo[],
    projectName: string,
    recheck?: PortConflictPrompt["recheck"],
  ) => Promise<boolean>;
  // The open prompt's ports, checked again: none left lets the start go on.
  settlePortConflict: (conflicts: main.PortConflictInfo[]) => void;
  addProject: () => void;
  addProjectForPeer: (slug: string, alias: string, connected?: boolean) => void;
  setUpLinuxHost: () => void;
  connectComputer: () => void;
  connectPhone: () => void;
  openServers: () => void;
  openSSHProject: () => void;
  openSSHProjectFor: (server: SshTarget) => void;
  closeAddProjectPicker: () => void;
  closeRemoteFolderPicker: () => void;
  createRemoteProjectFromFolder: (hostDir: string) => Promise<void>;
  // True when the folder turned out to be an archived project, which has no
  // sidebar row to select.
  noteAdoption: (adopted: AdoptedProject, requested: string, where: string) => Promise<boolean>;
  pickAddProjectKind: (kind: "local" | "ssh" | "clone") => Promise<void>;
  // Adopt a folder on this machine as a project; null when that failed (toasted).
  addLocalFolder: (dir: string) => Promise<AdoptedProject | null>;
  closeSSHModal: () => void;
  addSSHProject: (params: SSHProjectParams) => Promise<void>;
  openAddCloneModal: () => void;
  closeAddCloneModal: () => void;
  addCloneProject: (params: CloneProjectParams) => Promise<void>;
  pendingGeneratorRun: { projectName: string; spec: GeneratorRunSpec } | null;
  runGenerator: (opts: { folder: string; name: string; spec: GeneratorRunSpec }) => Promise<void>;
  clearPendingGeneratorRun: () => void;
  // Run-action / new-terminal requests (the mobile app's, or an action set to
  // run after something) waiting for their project's ProjectDetail, oldest
  // first, so several made at once each run.
  pendingRemoteActions: RemoteActionRequest[];
  triggerRemoteAction: (
    projectName: string,
    action: string | null,
    inputValues?: Record<string, string>,
    confirmed?: boolean,
    tab?: RemoteTabRequest,
  ) => void;
  clearPendingRemoteActions: (nonces: number[]) => void;
  // A "switch to config/notes/AI view" request from the sidebar context menu,
  // or an Automations tab for `lpm automations open`.
  // Selects+mounts the project, then parks the target view for the mounted
  // ProjectDetail's consumer effect (nonce lets an already-mounted detail re-fire).
  pendingDetailView: {
    projectName: string;
    view: ProjectDetailTarget;
    nonce: number;
  } | null;
  openProjectDetailView: (projectName: string, view: ProjectDetailTarget) => void;
  clearPendingDetailView: () => void;
  // A terminal-tab op (close / rename / pin / reorder) relayed from the mobile
  // app, or asked for in the sidebar. Addressed by terminal id, except those on
  // several tabs, which carry `ids`: reorder all of them in their new order,
  // closeIdle the ones to close. Consumed by the mounted ProjectDetail.
  pendingRemoteTerminalOp: {
    projectName: string;
    op: RemoteTerminalOp;
    id: string;
    label: string;
    emoji?: string;
    ids: string[];
    // The Claude account an "account" op moves the tab to.
    account?: string;
    // The conversation entry a "fork" or "forkCopy" op forks from.
    at?: string;
    nonce: number;
  } | null;
  // Mounts the project if it wasn't, without putting it on screen.
  triggerRemoteTerminalOp: (
    projectName: string,
    op: RemoteTerminalOp,
    id: string,
    label: string,
    ids: string[],
    emoji?: string,
    account?: string,
    at?: string,
  ) => void;
  clearPendingRemoteTerminalOp: () => void;
  // A "put this terminal on screen" request from a cross-project view. Selects+
  // mounts the owning project, then parks the terminal id for the mounted
  // ProjectDetail's consumer effect.
  pendingFocusTerminal: { projectName: string; terminalId: string; nonce: number } | null;
  focusProjectTerminal: (projectName: string, terminalId: string) => void;
  clearPendingFocusTerminal: () => void;
  // A peer Mac spawned a terminal on this host; surface it as a tab. When the
  // project is mounted the live tree adopts it via this op; when it isn't, the
  // tab is parked in the persisted tree cache for the next open.
  pendingAdoptTerminal: {
    projectName: string;
    id: string;
    label: string;
    opts: AdoptedTabOpts;
    nonce: number;
  } | null;
  adoptRemoteTerminal: (
    projectName: string,
    id: string,
    label: string,
    opts?: AdoptedTabOpts,
  ) => void;
  clearPendingAdoptTerminal: () => void;
  // Tabs moved here from another project (tabMove.ts), waiting for their new
  // project's tab tree. Queued, since several can be on their way at once.
  pendingTakeIns: { projectName: string; tab: TerminalInstance }[];
  takeInTerminal: (projectName: string, tab: TerminalInstance) => void;
  takeTakeIns: (projectName: string) => TerminalInstance[];
  // A peer Mac closed a terminal it had spawned here; drop the host tab holding
  // that pty id. Mounted projects remove it from the live tree via this op; a
  // parked (unmounted) tab is dropped from the persisted cache directly.
  pendingRemoveTerminal: { id: string; nonce: number } | null;
  removeRemoteTerminal: (id: string) => void;
  clearPendingRemoveTerminal: () => void;
  bulkDuplicate: (
    name: string,
    count: number,
    opts?: {
      mode?: DuplicateMode;
      excludeUncommitted?: boolean;
      reinstallDeps?: boolean;
      pullLatest?: boolean;
      labels?: string[];
      // Index-aligned with labels: what each copy is for, links included.
      abouts?: string[];
      folderIds?: string[];
      tasksPerCopy?: SpawnTask[][];
      // Index-aligned with labels/tasksPerCopy: the project each copy is
      // duplicated FROM — a local name or a prefixed peer name, so a copy can be
      // created on whichever Mac already has the project. Missing/empty entries
      // fall back to `name`. Never copies files between machines.
      targetsPerCopy?: string[];
      groupName?: string;
      // The issue new worktrees start from.
      issue?: IssueStart;
      // The branch they start from; unset for the commit the project is on.
      from?: string;
      // The pull request a single new copy starts on instead.
      pull?: Pick<ProjectPull, "number" | "title" | "fromFork">;
      // Why nothing could be made.
      onFailed?: (error: string) => void;
      // Reopens the dialog the request came from as it was, when nothing was made.
      editAgain?: () => void;
      // Called with each copy once it's in the list.
      onCreated?: (name: string) => void;
      // Stay on the current project instead of switching to the first copy.
      keepSelection?: boolean;
    },
  ) => Promise<void>;
  consumeSpawnTasks: (name: string) => void;
  queueSpawnTask: (name: string, task: SpawnTask) => void;
  removeProject: (name: string) => Promise<void>;
  removeProjectCascade: (name: string) => Promise<void>;
  removeProjectFromDisk: (name: string) => Promise<void>;
  removeProjectsBatch: (names: string[]) => Promise<string[]>;
  renameProject: (name: string, label: string) => Promise<void>;
  setProjectAbout: (name: string, about: string) => Promise<void>;
  setWorkStatus: (name: string, input: WorkStatusInput | null) => Promise<void>;
  moveProjectRoot: (name: string, newRoot: string) => Promise<void>;
  createGroup: (name: string, opts?: { initialMembers?: string[] }) => Promise<void>;
  renameGroup: (id: string, name: string) => Promise<void>;
  deleteGroup: (id: string, keepProjects?: boolean) => Promise<void>;
  toggleGroupCollapsed: (id: string) => Promise<void>;
  moveProjectToGroup: (name: string, groupId: string | null) => Promise<void>;
  moveProjectsToGroup: (names: string[], groupId: string | null) => Promise<void>;
  // Commit a full sidebar layout (on DnD drop): persists folders + order.
  applySidebarLayout: (layout: SidebarLayout) => Promise<void>;
  // Move a nested duplicate to another slot among the siblings under its parent.
  reorderDuplicate: (name: string, overName: string) => Promise<void>;
  // Re-place duplicates + append new projects after a project list refresh.
  // Never drops a name it can't see — only `forgetProjects` does that.
  reconcileSidebarLayout: (projects: ProjectInfo[]) => void;
  adoptSidebarLayout: (layout: SidebarLayout) => void;
  rehydrateSidebarLayout: () => Promise<void>;

  detachProject: (name: string) => Promise<void>;
  attachProject: (name: string) => Promise<void>;
  focusDetachedProject: (name: string) => Promise<boolean>;
  refreshDetached: () => Promise<void>;
  // `before` is the layout a drag started from, passed by the drop (see
  // buildLayoutUpdates); moves that weren't previewed leave it out. Resolves
  // false when nothing was saved: an unknown project, or a failed write (the
  // store has already toasted and resynced by then).
  reorderActions: (projectName: string, layout: ActionsLayout, before?: ActionsLayout) => Promise<boolean>;
  applyStructuralOp: (
    projectName: string,
    op: StructuralOp,
    level: ActionLevel,
  ) => Promise<void>;
  // Optimistic update without persist; final commit happens on drop via
  // reorderActions.
  previewReorderActions: (projectName: string, layout: ActionsLayout) => void;
  // Puts project list refreshes off until the returned release is called, so
  // they can't undo a drag's preview or a layout that is still being saved.
  holdProjectsRefresh: () => () => void;
  refreshAfterRename: (newName?: string) => Promise<void>;
}

// The project file's one write queue keeps a drag save and a zone or layer
// edit from racing their read-modify-write through each other.
function projectsEqual(a: ProjectInfo[], b: ProjectInfo[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export type AppSet = StoreApi<AppState>["setState"];
export type AppGet = StoreApi<AppState>["getState"];

// A label or About shows at once; if the app can't keep it, the list goes back
// to what's stored.
async function setProjectText(
  set: AppSet,
  get: AppGet,
  name: string,
  key: "label" | "about",
  text: string,
  save: (name: string, text: string) => Promise<unknown>,
  failed: string,
) {
  const next = text.trim();
  if ((get().projects.find((p) => p.name === name)?.[key] ?? "") === next) return;
  set((s) => ({ projects: s.projects.map((p) => (p.name === name ? { ...p, [key]: next || undefined } : p)) }));
  try {
    await save(name, next);
  } catch (err) {
    toast.error(`${failed}: ${err}`);
    await get().refreshProjects();
  }
}

function applyActionsLayoutToStore(
  set: AppSet,
  projectName: string,
  project: ProjectInfo,
  layout: ActionsLayout,
  before?: ActionsLayout,
): LayoutUpdates {
  const updates = buildLayoutUpdates(project.actions ?? [], layout, before, project.zones ?? []);
  set((s) => ({
    projects: s.projects.map((p) =>
      p.name === projectName
        ? {
            ...p,
            actions: sortByPosition(applyActionUpdates(p.actions ?? [], updates.actions)),
            zones:
              updates.zones.size === 0
                ? p.zones
                : sortByPosition(applyZoneUpdates(p.zones ?? [], updates.zones)),
          }
        : p,
    ),
  }));
  return updates;
}

// On failure, resync from disk so the optimistic state doesn't drift.
async function persistActionsLayoutOrRecover(
  get: AppGet,
  projectName: string,
  updates: LayoutUpdates,
): Promise<boolean> {
  try {
    await editProjectDoc(projectName, (doc) => patchLayoutDoc(doc, updates));
    return true;
  } catch (err) {
    toast.error(`Failed to save action order: ${err}`);
    // Not awaited: the caller's hold puts it off until the save is over.
    void get().refreshProjects();
    return false;
  }
}

// Menus' child order comes from the resolver: children span config layers,
// which a single doc can't reconstruct.
function structuralContext(get: AppGet, projectName: string): StructuralContext {
  const actions = get().projects.find((p) => p.name === projectName)?.actions ?? [];
  return { orderOf: (path) => menuChildOrderFor(actions, path) };
}

// A top-level button with nothing of its own: what a project file's position
// note shows once the button it placed is gone from the file declaring it.
function isEmptyButton(action: ActionInfo): boolean {
  const label = action.configLabel ?? action.label;
  const emoji = action.configEmoji ?? action.emoji;
  return !runsOnClick(action) && !action.children?.length && !emoji && (!label || label === action.name);
}

// Nesting a button declared in a shared file leaves behind the position notes
// drags wrote for it in project files, and alone each would show as an empty
// button. Every project the shared file reaches, where the button now resolves
// to one, loses its note: those on the same machine for the global file, the
// ones in the same checkout for a repo's.
async function clearLeftoverNotes(get: AppGet, key: string, level: ActionLevel, projectName: string): Promise<void> {
  if (level === "project") return;
  const machine = peerSlugOf(projectName);
  const root = get().projects.find((p) => p.name === projectName)?.root;
  const left = get().projects.filter(
    (p) =>
      peerSlugOf(p.name) === machine &&
      (level === "global" || p.root === root) &&
      (p.actions ?? []).some((a) => a.name === key && isEmptyButton(a)),
  );
  if (left.length === 0) return;
  for (const project of left) await editProjectDoc(project.name, (doc) => dropPlacementNote(doc, key));
  await get().refreshProjects();
}

// Held outside zustand state because functions don't belong in store
// snapshots (devtools, persistence, etc.). At most one prompt is open
// at a time, so a single slot is enough.
let resolvePortConflictPromise: ((ok: boolean) => void) | null = null;

function templatesEqual(a: main.TemplateInfo[], b: main.TemplateInfo[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].name !== b[i].name || a[i].path !== b[i].path) return false;
  }
  return true;
}

// Monotonic id for phone-relayed requests (run-action / terminal-op). Never
// derived from the pending slot: it is cleared after each consume, so a
// derived nonce would restart at 1 and match the consumer's already-consumed
// latch — silently dropping every request after the first.
let remoteRequestNonce = 0;

export interface RemoteActionRequest {
  projectName: string;
  // The action's (possibly composite) name, or null for a plain new terminal.
  action: string | null;
  nonce: number;
  // Relayed from mobile after it ran the inputs + confirm gauntlet on the phone.
  inputValues?: Record<string, string>;
  confirmed?: boolean;
  // Run without putting the project on screen: nothing here asks the person
  // at this Mac anything, so they keep their place.
  background: boolean;
  // A new tab the phone asked for: an agent to start, or a past
  // conversation to continue, instead of a plain shell; or the first
  // prompt for the agent `action` opens.
  tab?: RemoteTabRequest;
}

// Monotonic id for queued spawn tasks. Kept separate from the pending slot so a
// consumed-then-recreated entry never restarts below the consumer's latch and
// gets silently dropped — the same hazard `remoteRequestNonce` guards against.
let spawnTaskNonce = 0;
let pendingDuplicateNonce = 0;

// Monotonic ids for the list refreshes. Overlapping calls (the 10s poll,
// debounced events, post-invoke refreshes) can resolve out of order, and
// whichever resolved last would win the set — letting a slow stale response
// overwrite newer state. A response only lands while its call is still the
// latest started; otherwise it is dropped and the newer in-flight call lands.
let projectsRefreshSeq = 0;
let templatesRefreshSeq = 0;
let detachedRefreshSeq = 0;

// Rejected from a remote clone wait when the peer drops mid-clone, so the caller
// can distinguish "connection lost" (toast) from a clone failure (modal error).
class LostPeerError extends Error {
  constructor() {
    super(`Lost connection to the remote ${MACHINE.noun}.`);
    this.name = "LostPeerError";
  }
}

// Invoke `onLost` when the given peer is no longer connected. Returns an
// unsubscribe for the underlying peer-state-changed listener.
function watchPeerLoss(slug: string, onLost: () => void): () => void {
  return EventsOn("peer-state-changed", () => {
    void PeerState()
      .then((s) => {
        const peers =
          (s as { peers?: { slug: string; connected: boolean }[] } | null)?.peers ?? [];
        if (!peers.some((pe) => pe.slug === slug && pe.connected)) onLost();
      })
      .catch(() => {});
  });
}

// Wait for a clone started on a peer via StartCloneProject to finish. Resolves on
// the matching `clone-done` (peer payloads arrive translated, so match on the
// prefixed name); rejects on a clone error, or with LostPeerError if the peer
// disconnects mid-clone. Listeners are torn down on settle or via `cancel`, so no
// global subscription leaks when the start call itself fails.
function waitForRemoteClone(
  prefixedName: string,
  slug: string,
): { promise: Promise<void>; cancel: () => void } {
  let cleanup = () => {};
  const promise = new Promise<void>((resolve, reject) => {
    let off = () => {};
    let offPeer = () => {};
    cleanup = () => {
      off();
      offPeer();
    };
    off = EventsOn("clone-done", (payload) => {
      const p = payload as { name?: string; ok?: boolean; error?: string } | null;
      if (!p || p.name !== prefixedName) return;
      cleanup();
      if (p.ok) resolve();
      else reject(new Error(p.error || "Clone failed"));
    });
    offPeer = watchPeerLoss(slug, () => {
      cleanup();
      reject(new LostPeerError());
    });
  });
  return { promise, cancel: () => cleanup() };
}

const DUPLICATE_STATUS_POLL_MS = 10_000;

// Collect `duplicate-done` outcomes for duplicates started on a peer via
// StartDuplicateProject. Must be created BEFORE the first start call: the peer
// event tap is installed per-subscription via an async listen(), so subscribing
// only after the (full peer round-trip) start call could drop a fast duplicate's
// event and leave its waiter hanging forever. Events arriving before their
// `wait` are buffered by copy name; a peer disconnect rejects all pending and
// future waits with LostPeerError. The event is only the fast path — the host
// forwards it over a bounded queue that drops frames under load — so each wait
// also polls the host's authoritative `duplicate_status` registry until it
// settles. `dispose` tears down the listeners and any live polls.
function collectRemoteDuplicates(slug: string): {
  wait: (prefixedName: string) => Promise<void>;
  dispose: () => void;
} {
  type Outcome = { ok: boolean; error?: string };
  interface Waiter {
    settle: (o: Outcome) => void;
    fail: (e: Error) => void;
  }
  const buffered = new Map<string, Outcome>();
  const pending = new Map<string, Waiter>();
  let lost = false;
  const failure = (o: Outcome) => new Error(o.error || "Duplicate failed");
  const off = EventsOn("duplicate-done", (payload) => {
    const p = payload as { name?: string; ok?: boolean; error?: string } | null;
    if (!p || typeof p.name !== "string") return;
    const outcome: Outcome = { ok: p.ok === true, error: p.error };
    const waiter = pending.get(p.name);
    if (waiter) waiter.settle(outcome);
    else buffered.set(p.name, outcome);
  });
  const offPeer = watchPeerLoss(slug, () => {
    lost = true;
    const waiters = [...pending.values()];
    for (const w of waiters) w.fail(new LostPeerError());
  });
  return {
    wait: (prefixedName) => {
      const seen = buffered.get(prefixedName);
      if (seen) {
        buffered.delete(prefixedName);
        return seen.ok ? Promise.resolve() : Promise.reject(failure(seen));
      }
      if (lost) return Promise.reject(new LostPeerError());
      return new Promise<void>((resolve, reject) => {
        const poll = setInterval(() => {
          void DuplicateStatus(prefixedName)
            .then((status) => {
              const waiter = pending.get(prefixedName);
              if (!waiter) return;
              const done = (status as { done?: { ok?: boolean; error?: string } } | null)?.done;
              if (done) waiter.settle({ ok: done.ok === true, error: done.error ?? undefined });
              else if (status === "unknown") {
                waiter.fail(
                  new Error(`The remote ${MACHINE.noun} no longer reports this copy — it may have restarted.`),
                );
              }
            })
            .catch(() => {});
        }, DUPLICATE_STATUS_POLL_MS);
        const finish = () => {
          clearInterval(poll);
          pending.delete(prefixedName);
        };
        pending.set(prefixedName, {
          settle: (o) => {
            finish();
            if (o.ok) resolve();
            else reject(failure(o));
          },
          fail: (e) => {
            finish();
            reject(e);
          },
        });
      });
    },
    dispose: () => {
      off();
      offPeer();
      for (const w of pending.values()) w.fail(new LostPeerError());
    },
  };
}

const projectsByName = (projects: ProjectInfo[]): Map<string, ProjectInfo> =>
  new Map(projects.map((p) => [p.name, p]));

// Names of top-level (non-duplicate) projects — the only names that ever
// appear in `sidebarOrder` or a folder's `members`. A project is a duplicate
// when its parent exists in the list (mirrors Sidebar's `isChild`).
function topLevelProjectNames(projects: ProjectInfo[]): string[] {
  const names = new Set(projects.map((p) => p.name));
  return projects.filter((p) => !isDuplicate(p, names)).map((p) => p.name);
}

// A folder member is any existing project: placing a duplicate in a folder
// promotes it out of its parent's nesting and onto the folder's level.
// Unknown names -> none.
function resolveMemberName(projects: ProjectInfo[], name: string): string | undefined {
  return projects.some((p) => p.name === name) ? name : undefined;
}

// Folders -> groups.json; order -> settings (sidebarOrder + the flattened
// projectOrder the backend reads). saveSettings dirty-checks, so a folders-only
// change (e.g. collapse) skips the settings write.
//
// Both writes replace the file wholesale, so the layout is first three-way
// merged against what's on disk right now — otherwise an instance holding an
// older copy erases folders another instance (or the phone) just wrote. `base`
// is the layout this change started from, which is what tells a folder we
// deleted apart from one someone else added. Returns the layout that actually
// landed, which the caller adopts as its state.
async function persistSidebarLayout(
  layout: SidebarLayout,
  base: SidebarLayout,
  known: Set<string>,
  projects: ProjectInfo[],
): Promise<SidebarLayout> {
  // Unread, disk could hold folders this layout would write over.
  const [cfg, fresh] = await Promise.all([loadGroups(), loadSettings()]);
  const disk: SidebarLayout = { order: fresh.sidebarOrder ?? [], groups: cfg.groups };
  const merged = mergeWithDisk(layout, base, disk, known);
  await Promise.all([
    saveGroups({ groups: merged.groups }),
    saveSettings({
      sidebarOrder: merged.order,
      projectOrder: flattenForProjectOrder(merged, projects),
    }),
  ]);
  return merged;
}

// The names a merge may adopt from disk: every local project, peers excluded
// (they render in their own sections and never join the layout).
function layoutNames(projects: ProjectInfo[]): Set<string> {
  return new Set(projects.filter((p) => !isPeerName(p.name)).map((p) => p.name));
}

const SSH_FORM_OPEN = {
  sshModalOpen: true,
  addProjectPickerOpen: false,
  addProjectTarget: null,
  addProjectStart: null,
};

export const useAppStore = create<AppState>((set, get) => ({
  projects: [],
  projectsLoad: "loading",
  templates: [],

  groups: [],
  sidebarOrder: [],
  foldersRead: false,

  selected: null,
  selectedTemplate: null,
  view: "projects",
  settingsTab: "general",
  settingsMachine: null,
  settingsSearch: NO_SETTINGS_SEARCH,
  sidebarCollapsed: false,
  feedbackOpen: false,
  feedbackSeed: "",
  supportOpen: false,
  usageOpen: false,
  visited: new Set<string>(),
  mruProjects: [],
  duplicatingNames: [],
  pendingDuplicates: [],
  spawnTasks: {},
  removingNames: new Set<string>(),
  removingGroups: new Set<string>(),
  addProjectPickerOpen: false,
  addProjectTarget: null,
  addProjectStart: null,
  remoteFolderPickerOpen: false,
  sshModalOpen: false,
  sshPrefill: null,
  addingSSHProject: false,
  cloneModalOpen: false,
  addingCloneProject: false,
  portConflict: null,
  resolvingPortConflict: false,
  detached: new Set<string>(),

  // Any view, Settings included, opens on this machine; openMachineSettings is
  // the way to a connected one's. All three drop what Settings was searched for:
  // the page asked for is the one to show, not the last result opened.
  setView: (view) => set({ view, settingsMachine: null, settingsSearch: NO_SETTINGS_SEARCH }),
  // Between Settings and the pages it opens, staying on the machine it shows.
  navigateSettings: (view) => set({ view }),
  setSettingsTab: (settingsTab) => set({ settingsTab }),
  openSettingsTab: (settingsTab) =>
    set({ view: "settings", settingsTab, settingsMachine: null, settingsSearch: NO_SETTINGS_SEARCH }),

  setSettingsMachine: (settingsMachine) => set({ settingsMachine }),
  setSettingsSearch: (settingsSearch) => set({ settingsSearch }),

  openMachineSettings: (slug) =>
    set({ view: "settings", settingsTab: "general", settingsMachine: slug, settingsSearch: NO_SETTINGS_SEARCH }),

  setSidebarCollapsed: (next) =>
    set((s) => ({
      sidebarCollapsed:
        typeof next === "function" ? next(s.sidebarCollapsed) : next,
    })),

  setFeedbackOpen: (feedbackOpen) => set({ feedbackOpen }),

  openFeedbackWith: (feedbackSeed) => set({ feedbackSeed, feedbackOpen: true, supportOpen: false }),

  setSupportOpen: (supportOpen) => set({ supportOpen }),

  setUsageOpen: (usageOpen) => set({ usageOpen }),

  selectProject: (name) =>
    set((s) => ({
      selected: name,
      selectedTemplate: null,
      view: "projects",
      mruProjects: [name, ...s.mruProjects.filter((n) => n !== name)],
    })),

  clearSelection: () => set({ selected: null }),

  markVisited: (name) =>
    set((s) =>
      s.visited.has(name) ? s : { visited: new Set([...s.visited, name]) },
    ),

  pruneVisitedToProjects: () =>
    set((s) => {
      const existing = new Set(s.projects.map((p) => p.name));
      const next = new Set([...s.visited].filter((name) => existing.has(name)));
      return next.size === s.visited.size ? s : { visited: next };
    }),

  refreshProjects: async () => {
    if (refreshHeld()) return deferRefresh();
    const seq = ++projectsRefreshSeq;
    try {
      const opening = get().openedArchive;
      const [listed, opened] = await Promise.all([
        ListProjects(),
        opening ? (GetProject(opening) as Promise<ProjectInfo | null>).catch(() => null) : null,
      ]);
      if (seq !== projectsRefreshSeq) return;
      // Listed again means it was unarchived, here or elsewhere.
      const unarchived = !!opening && Array.isArray(listed) && listed.some((p) => p.name === opening);
      if (unarchived && get().openedArchive === opening) set({ openedArchive: null });
      const list =
        Array.isArray(listed) && opened && !unarchived ? [...listed, { ...opened, archived: true }] : listed;
      // Read before a drag or a layout save began: it would undo them.
      if (refreshHeld()) return deferRefresh();
      // A non-array means the listing failed (the backend errors rather than
      // reporting an empty ~/.lpm/projects it couldn't read) — keep the last
      // known list instead of treating every project as gone.
      if (!Array.isArray(list)) {
        reportError("projects.refresh_failed", new Error("project list unavailable"));
        if (get().projectsLoad !== "loaded") set({ projectsLoad: "failed" });
        return;
      }
      // Status-only refreshes (the 10s poll, agent status events) leave the
      // project set unchanged — skip the reconcile, which can only differ when
      // projects are added or removed.
      if (projectsEqual(get().projects, list)) {
        if (get().projectsLoad !== "loaded") set({ projectsLoad: "loaded" });
        return;
      }
      rememberProjectTabs(list);
      set({ projects: list, projectsLoad: "loaded" });
      get().reconcileSidebarLayout(list);
    } catch (err) {
      reportError("projects.refresh_failed", err);
      if (seq === projectsRefreshSeq && get().projectsLoad !== "loaded") set({ projectsLoad: "failed" });
    }
  },

  openedArchive: null,

  openArchived: async (name) => {
    const open = get().openedArchive;
    if (open && open !== name) await get().closeArchived(open);
    set({ openedArchive: name });
    await get().refreshProjects();
    if (get().projects.some((p) => p.name === name)) {
      get().selectProject(name);
      return;
    }
    if (get().openedArchive === name) set({ openedArchive: null });
    toast.error("Couldn't open the archived project");
  },

  closeArchived: async (name) => {
    if (get().openedArchive !== name) return;
    const running = () => get().projects.some((p) => p.name === name && p.running);
    if (running()) {
      await get().stopProject(name);
      if (running()) return;
    }
    set((s) => ({ openedArchive: null, ...(s.selected === name && { selected: null }) }));
    await get().refreshProjects();
  },

  reconcileSidebarLayout: (projects) => {
    if (!get().foldersRead) {
      void get()
        .rehydrateSidebarLayout()
        .then(() => get().foldersRead && get().reconcileSidebarLayout(get().projects));
      return;
    }
    // Remote (peer) projects render in their Mac's own section — their order
    // lives in settings.peerProjectOrder, never in sidebarOrder or folders, so
    // keep them out of the layout.
    const local = listedProjects(projects).filter((p) => !isPeerName(p.name));
    const before: SidebarLayout = { order: get().sidebarOrder, groups: get().groups };
    const after = reconcile(
      before,
      topLevelProjectNames(local),
      local.map((p) => p.name),
    );
    if (layoutsEqual(before, after)) return;
    set({ sidebarOrder: after.order, groups: after.groups });
    persistSidebarLayout(after, before, layoutNames(projects), projects)
      .then((merged) => get().adoptSidebarLayout(merged))
      .catch((err) => reportError("sidebar.save_failed", err));
  },

  // Take the layout a persist actually landed (it may carry folders or
  // placements merged in from another instance), without writing again.
  adoptSidebarLayout: (layout) => {
    const current: SidebarLayout = { order: get().sidebarOrder, groups: get().groups };
    if (layoutsEqual(current, layout)) return;
    set({ sidebarOrder: layout.order, groups: layout.groups });
  },

  // Adopt an external groups.json write (another lpm instance sharing ~/.lpm,
  // or the phone through remote.rs). Saves merge against disk rather than
  // overwriting it, so this is convergence rather than the only thing standing
  // between a stale layout and someone else's folders.
  rehydrateSidebarLayout: async () => {
    try {
      const [cfg, fresh] = await Promise.all([loadGroups(), loadSettings()]);
      const next: SidebarLayout = {
        order: fresh.sidebarOrder ?? [],
        groups: cfg.groups,
      };
      const prev: SidebarLayout = { order: get().sidebarOrder, groups: get().groups };
      if (get().foldersRead && layoutsEqual(prev, next)) return;
      set({ sidebarOrder: next.order, groups: next.groups, foldersRead: true });
    } catch (err) {
      reportError("sidebar.rehydrate_failed", err);
    }
  },

  refreshTemplates: async () => {
    const seq = ++templatesRefreshSeq;
    try {
      const list = (await ListTemplates()) || [];
      if (seq !== templatesRefreshSeq) return;
      set((s) => (templatesEqual(s.templates, list) ? s : { templates: list }));
    } catch (err) {
      reportError("templates.refresh_failed", err);
    }
  },

  selectTemplate: (name) =>
    set({ selectedTemplate: name, settingsTab: "templates", view: "template" }),


  startProject: async (name, profile, unchecked = false) => {
    const label = displayNameForProjectName(name, get().projects);
    const project = get().projects.find((p) => p.name === name);
    if (!unchecked && project && !project.running && !project.isRemote) {
      const items = await missingBeforeStart(name, profile);
      if (items?.length) {
        const { detached, selectProject } = get();
        const start = () => void get().startProject(name, profile, true);
        holdStart({ project: name, label, profile, items, detached, show: () => selectProject(name), start });
        return;
      }
    }
    useStartCheck.getState().drop(name);
    try {
      const conflicts = (await CheckPortConflicts(name, profile)) || [];
      if (conflicts.length > 0) {
        const ok = await get().resolvePortConflicts(
          `Cannot start "${label}"`,
          conflicts,
          name,
          async () => (await CheckPortConflicts(name, profile)) || [],
        );
        if (!ok) return;
      }
      await StartProject(name, profile);
      await get().refreshProjects();
    } catch (err) {
      toast.error(`Failed to start ${label}: ${err}`);
    }
  },

  stopProject: async (name) => {
    try {
      await StopProject(name);
      await get().refreshProjects();
    } catch (err) {
      toast.error(`Failed to stop ${displayNameForProjectName(name, get().projects)}: ${err}`);
    }
  },

  // Without a profile, the services that were started come back up as they were.
  restartProject: async (name, profile) => {
    const started = (get().projects.find((p) => p.name === name)?.services ?? []).map((s) => s.name);
    try {
      await StopProject(name);
      if (profile || started.length === 0) {
        await get().startProject(name, profile, true);
        return;
      }
      await StartProjectWithServices(name, started);
      await get().refreshProjects();
    } catch (err) {
      toast.error(`Failed to restart ${displayNameForProjectName(name, get().projects)}: ${err}`);
    }
  },

  toggleProjectRunning: async (name) => {
    const project = get().projects.find((p) => p.name === name);
    if (!project) return;
    if (project.running) {
      await get().stopProject(name);
      return;
    }
    await get().startProject(name, projectStartProfile(project));
  },

  cancelPortConflict: () => {
    resolvePortConflictPromise?.(false);
    resolvePortConflictPromise = null;
    set({ portConflict: null, resolvingPortConflict: false });
  },

  confirmPortConflict: async () => {
    const prompt = get().portConflict;
    if (!prompt) return;
    set({ resolvingPortConflict: true });
    try {
      await Promise.all(prompt.conflicts.map((c) => ResolvePortConflict(c, prompt.projectName)));
      set({ portConflict: null, resolvingPortConflict: false });
      resolvePortConflictPromise?.(true);
      resolvePortConflictPromise = null;
    } catch (err) {
      set({ resolvingPortConflict: false });
      toast.error(`Failed to free port: ${err}`);
    }
  },

  triggerPortConflictPrompt: (title, conflicts, projectName, recheck) =>
    new Promise<boolean>((resolve) => {
      resolvePortConflictPromise?.(false);
      resolvePortConflictPromise = resolve;
      set({ portConflict: { title, conflicts, projectName, recheck } });
    }),

  settlePortConflict: (conflicts) => {
    const prompt = get().portConflict;
    if (!prompt) return;
    if (conflicts.length > 0) {
      set({ portConflict: { ...prompt, conflicts }, resolvingPortConflict: false });
      return;
    }
    set({ portConflict: null, resolvingPortConflict: false });
    resolvePortConflictPromise?.(true);
    resolvePortConflictPromise = null;
  },

  resolvePortConflicts: async (title, conflicts, projectName, recheck) => {
    const policyOf = (c: main.PortConflictInfo) => c.portConflict || "ask";
    const noun = (cs: main.PortConflictInfo[]) => (cs.length > 1 ? "ports" : "port");
    const list = (cs: main.PortConflictInfo[]) => cs.map((c) => c.port).join(", ");

    const fails = conflicts.filter((c) => policyOf(c) === "fail");
    if (fails.length > 0) {
      toast.error(`${title}: ${noun(fails)} ${list(fails)} in use`);
      return false;
    }
    const frees = conflicts.filter((c) => policyOf(c) === "free");
    if (frees.length > 0) {
      try {
        await Promise.all(frees.map((c) => ResolvePortConflict(c, projectName)));
        toast.success(`Freed ${noun(frees)} ${list(frees)}`);
      } catch (err) {
        toast.error(`Failed to free port: ${err}`);
        return false;
      }
    }
    const asks = conflicts.filter((c) => policyOf(c) === "ask");
    if (asks.length > 0) {
      return await get().triggerPortConflictPrompt(title, asks, projectName, recheck);
    }
    return true;
  },

  toggleService: async (name, service) => {
    const project = get().projects.find((p) => p.name === name);
    const stopping = !!project && liveServices(project).some((s) => s.name === service);
    try {
      if (!stopping) {
        const check = async () => (await CheckPortConflictsForServices(name, [service])) || [];
        const conflicts = await check();
        if (conflicts.length > 0) {
          const ok = await get().resolvePortConflicts(`Cannot start "${service}"`, conflicts, name, check);
          if (!ok) return;
        }
      }
      await ToggleProjectService(name, service);
      await get().refreshProjects();
    } catch (err) {
      toast.error(`Failed to toggle ${service}: ${err}`);
    }
  },

  restartService: async (name, service) => {
    try {
      await RestartProjectService(name, service);
      await get().refreshProjects();
    } catch (err) {
      toast.error(`Failed to restart ${service}: ${err}`);
    }
  },

  stopService: async (name, service) => {
    try {
      await StopProjectService(name, service);
      await get().refreshProjects();
    } catch (err) {
      toast.error(`Failed to stop ${service}: ${err}`);
    }
  },

  stopRestartingService: async (name, service) => {
    try {
      await StopRestartingService(name, service);
      await get().refreshProjects();
    } catch (err) {
      toast.error(`Failed to stop restarting ${service}: ${err}`);
    }
  },

  addProject: () => set({ addProjectTarget: null, addProjectStart: null, addProjectPickerOpen: true }),

  addProjectForPeer: (slug, alias, connected) =>
    set({ addProjectTarget: { slug, alias, connected }, addProjectStart: null, addProjectPickerOpen: true }),

  setUpLinuxHost: () =>
    set({
      sshModalOpen: false,
      sshPrefill: null,
      addProjectTarget: null,
      addProjectStart: "linux-host",
      addProjectPickerOpen: true,
    }),

  connectComputer: () =>
    set({ addProjectTarget: null, addProjectStart: "computer", addProjectPickerOpen: true }),

  connectPhone: () =>
    set({ addProjectTarget: null, addProjectStart: "phone", addProjectPickerOpen: true }),

  openServers: () =>
    set({ addProjectTarget: null, addProjectStart: "server", addProjectPickerOpen: true }),

  openSSHProject: () => set({ ...SSH_FORM_OPEN, sshPrefill: null }),

  openSSHProjectFor: (server) => set({ ...SSH_FORM_OPEN, sshPrefill: server }),

  closeAddProjectPicker: () =>
    set({ addProjectPickerOpen: false, addProjectTarget: null, addProjectStart: null }),

  closeRemoteFolderPicker: () =>
    set({ remoteFolderPickerOpen: false, addProjectTarget: null }),

  createRemoteProjectFromFolder: async (hostDir) => {
    const target = get().addProjectTarget;
    if (!target) return;
    const name = folderBaseName(hostDir);
    try {
      // The marked root routes CreateProject to the peer (marker stripped before
      // it reaches the host), so the folder is adopted on the remote Mac.
      const adopted = adoptedProject(
        await CreateProject(name, prefixRoot(target.slug, hostDir)),
        prefixName(target.slug, name),
      );
      await get().refreshProjects();
      const archived = await get().noteAdoption(adopted, name, target.alias);
      set({
        ...(archived ? {} : { selected: adopted.name, view: "projects" as const }),
        remoteFolderPickerOpen: false,
        addProjectTarget: null,
      });
    } catch (err) {
      toast.error(`Failed to add project on ${target.alias}: ${err}`);
    }
  },

  // Say so when a folder didn't land under its own name: it was already a
  // project (shown under whatever label it carries), or that name was taken.
  // And say what its files turned into, so the user knows there is no
  // placeholder to replace.
  noteAdoption: async (adopted, requested, where) => {
    // Loaded on demand: the archive store builds on this one.
    if (adopted.existing && !get().projects.some((p) => p.name === adopted.name)) {
      const { noteArchivedAdoption } = await import("./archivedAdoption");
      if (noteArchivedAdoption(adopted.name)) return true;
    }
    const listed = get().projects.some((p) => p.name === adopted.name);
    const label = listed ? displayNameForProjectName(adopted.name, get().projects) : undefined;
    const notice = adoptionNotice(adopted, requested, label, where);
    if (notice) toast.info(notice);
    const found = detectionNotice(adopted.services);
    if (found) toast.success(found);
    return false;
  },

  pickAddProjectKind: async (kind) => {
    const target = get().addProjectTarget;
    set({ addProjectPickerOpen: false });
    if (kind === "ssh") {
      set({ sshModalOpen: true, sshPrefill: null });
      return;
    }
    if (kind === "clone") {
      set({ cloneModalOpen: true });
      return;
    }
    // Local Folder: on a peer, browse the host filesystem; locally, use the
    // native picker.
    if (target) {
      set({ remoteFolderPickerOpen: true });
      return;
    }
    try {
      const dir = await BrowseFolder(getSettings().defaultProjectDirectory);
      if (!dir) return;
      const adopted = await get().addLocalFolder(dir);
      if (adopted) set({ selected: adopted.name, view: "projects" });
    } catch (err) {
      toast.error(`Failed to add project: ${err}`);
    }
  },

  addLocalFolder: async (dir) => {
    try {
      const name = folderBaseName(dir);
      const adopted = adoptedProject(await CreateProject(name, dir), name);
      await get().refreshProjects();
      return (await get().noteAdoption(adopted, name, "")) ? null : adopted;
    } catch (err) {
      toast.error(`Failed to add project: ${err}`);
      return null;
    }
  },

  pendingGeneratorRun: null,

  clearPendingGeneratorRun: () => set({ pendingGeneratorRun: null }),

  pendingRemoteActions: [],

  // Mount/activate the target project (only a mounted ProjectDetail has a live
  // TerminalView to run in), then park the request for its consumer effect.
  // An action the phone didn't confirm (an older phone) asks for its inputs
  // and confirmation here, so it brings the project on screen; anything else
  // runs where the project is.
  triggerRemoteAction: (projectName, action, inputValues, confirmed, tab) =>
    set((s) => {
      const background = !tab?.focus && (!action || confirmed === true);
      const request = { projectName, action, nonce: ++remoteRequestNonce, inputValues, confirmed, background, tab };
      // Only one project can be on screen: the newest request for that wins.
      const kept = background ? s.pendingRemoteActions : s.pendingRemoteActions.filter((r) => r.background);
      return {
        ...(background ? {} : { selected: projectName, view: "projects" as const }),
        visited: s.visited.has(projectName) ? s.visited : new Set([...s.visited, projectName]),
        pendingRemoteActions: [...kept, request],
      };
    }),

  clearPendingRemoteActions: (nonces) =>
    set((s) => ({ pendingRemoteActions: s.pendingRemoteActions.filter((r) => !nonces.includes(r.nonce)) })),

  pendingDetailView: null,

  openProjectDetailView: (projectName, view) =>
    set((s) => ({
      selected: projectName,
      selectedTemplate: null,
      view: "projects",
      visited: new Set([...s.visited, projectName]),
      mruProjects: [projectName, ...s.mruProjects.filter((n) => n !== projectName)],
      pendingDetailView: { projectName, view, nonce: ++remoteRequestNonce },
    })),

  clearPendingDetailView: () => set({ pendingDetailView: null }),

  pendingRemoteTerminalOp: null,

  triggerRemoteTerminalOp: (projectName, op, id, label, ids, emoji, account, at) =>
    set((s) => ({
      visited: s.visited.has(projectName) ? s.visited : new Set([...s.visited, projectName]),
      pendingRemoteTerminalOp: {
        projectName,
        op,
        id,
        label,
        emoji,
        ids,
        account,
        at,
        nonce: ++remoteRequestNonce,
      },
    })),

  clearPendingRemoteTerminalOp: () => set({ pendingRemoteTerminalOp: null }),

  pendingFocusTerminal: null,

  focusProjectTerminal: (projectName, terminalId) =>
    set((s) => {
      const pendingFocusTerminal = {
        projectName,
        terminalId,
        nonce: ++remoteRequestNonce,
      };
      // The global Terminals are a view of their own, not a project: nothing to
      // select, and no place in the recently-used list.
      if (projectName === GLOBAL_TERMINALS_KEY) {
        // Support's agent runs there with no tab: its chat is the support window.
        if (isSupportTerminal(terminalId)) return { supportOpen: true };
        return { view: "terminals", pendingFocusTerminal };
      }
      return {
        selected: projectName,
        selectedTemplate: null,
        view: "projects",
        visited: new Set([...s.visited, projectName]),
        mruProjects: [projectName, ...s.mruProjects.filter((n) => n !== projectName)],
        pendingFocusTerminal,
      };
    }),

  clearPendingFocusTerminal: () => set({ pendingFocusTerminal: null }),

  pendingAdoptTerminal: null,

  pendingTakeIns: [],

  takeInTerminal: (projectName, tab) =>
    set((s) => ({
      visited: s.visited.has(projectName) ? s.visited : new Set([...s.visited, projectName]),
      pendingTakeIns: [...s.pendingTakeIns, { projectName, tab }],
    })),

  takeTakeIns: (projectName) => {
    const mine = get().pendingTakeIns.filter((p) => p.projectName === projectName);
    if (mine.length === 0) return [];
    set((s) => ({ pendingTakeIns: s.pendingTakeIns.filter((p) => p.projectName !== projectName) }));
    return mine.map((p) => p.tab);
  },

  adoptRemoteTerminal: (projectName, id, label, opts) => {
    const s = get();
    const mounted =
      s.visited.has(projectName) ||
      s.selected === projectName ||
      s.detached.has(projectName);
    if (mounted) {
      set({
        pendingAdoptTerminal: {
          projectName,
          id,
          label,
          opts: opts ?? {},
          nonce: ++remoteRequestNonce,
        },
      });
      return;
    }
    void appendPersistedTab(projectName, {
      id,
      label,
      ...(opts?.startCmd ? { startCmd: opts.startCmd } : {}),
      ...(opts?.resumeCmd ? { resumeCmd: opts.resumeCmd } : {}),
      ...(opts?.actionName ? { actionName: opts.actionName } : {}),
      ...(opts?.emoji ? { emoji: opts.emoji } : {}),
      ...(opts?.color ? { color: opts.color } : {}),
      ...(opts?.restoreHere ? { restoreHere: true } : {}),
    });
  },

  clearPendingAdoptTerminal: () => set({ pendingAdoptTerminal: null }),

  pendingRemoveTerminal: null,

  removeRemoteTerminal: (id) => {
    // The tab may be parked in the persisted cache (project unmounted) or live
    // in a mounted tree — and since a mounted project's persisted snapshot also
    // carries adopted-tab ids, the two overlap. Do both: unknown ids no-op on
    // either path, and skipping the broadcast would let the mounted tree
    // persist the entry right back.
    removePersistedTabById(id);
    set({ pendingRemoveTerminal: { id, nonce: ++remoteRequestNonce } });
  },

  clearPendingRemoveTerminal: () => set({ pendingRemoveTerminal: null }),

  runGenerator: async ({ folder, name, spec }) => {
    try {
      await CreateProject(name, folder);
      await get().refreshProjects();
      set({
        selected: name,
        view: "projects",
        addProjectPickerOpen: false,
        pendingGeneratorRun: { projectName: name, spec },
      });
    } catch (err) {
      toast.error(`Failed to create project: ${err}`);
    }
  },

  closeSSHModal: () => set({ sshModalOpen: false, sshPrefill: null }),

  openAddCloneModal: () => set({ cloneModalOpen: true }),

  closeAddCloneModal: () => set({ cloneModalOpen: false, addProjectTarget: null }),

  addCloneProject: async (params) => {
    if (get().addingCloneProject) return;
    const name = params.name.trim();
    const url = params.url.trim();
    const branch = params.branch.trim();
    const destParent = params.destParent.trim();
    if (!name || !url || !destParent) {
      throw new Error(
        "Repository URL, destination, and project name are required.",
      );
    }
    const target = get().addProjectTarget;
    set({ addingCloneProject: true });
    try {
      if (target) {
        // Remote clone: the host runs it on a background thread (it can outlast
        // the peer dispatch timeout) and reports the result via `clone-done`.
        const prefixed = prefixName(target.slug, name);
        const waiter = waitForRemoteClone(prefixed, target.slug);
        try {
          await StartCloneProject(name, url, branch, prefixRoot(target.slug, destParent), params.cloneId);
        } catch (err) {
          waiter.cancel();
          throw err;
        }
        await waiter.promise;
        await get().refreshProjects();
        set({
          selected: prefixed,
          view: "projects",
          cloneModalOpen: false,
          addProjectTarget: null,
        });
        toast.success(`Cloned ${name} on ${target.alias}`);
      } else {
        const services = serviceNames(
          await CreateProjectFromClone(name, url, branch, destParent, params.cloneId),
        );
        await get().refreshProjects();
        set({
          selected: name,
          view: "projects",
          cloneModalOpen: false,
        });
        toast.success(`Cloned ${name}`);
        const found = detectionNotice(services);
        if (found) toast.success(found);
      }
    } catch (err) {
      // A dropped peer surfaces as a toast (the modal error line covers clone
      // failures); rethrow so the modal clears its busy state and shows it too.
      if (err instanceof LostPeerError) toast.error(err.message);
      throw err;
    } finally {
      set({ addingCloneProject: false });
    }
  },

  addSSHProject: async (params) => {
    if (get().addingSSHProject) return;
    set({ addingSSHProject: true });
    try {
      await CreateSSHProject(params.name, {
        host: params.host,
        user: params.user,
        port: params.port,
        key: params.key,
        dir: params.dir,
      });
      await get().refreshProjects();
      set({
        selected: params.name,
        view: "projects",
        sshModalOpen: false,
        sshPrefill: null,
      });
    } finally {
      set({ addingSSHProject: false });
    }
  },

  bulkDuplicate: async (name, count, opts = {}) => {
    if (count < 1) return;
    const tasksPerCopy = opts.tasksPerCopy ?? [];
    const worktree = opts.mode === "worktree";
    set((s) => ({ duplicatingNames: [...s.duplicatingNames, name] }));
    const noun = (n: number) =>
      n === 1
        ? worktree
          ? "worktree"
          : "copy"
        : worktree
          ? "worktrees"
          : "copies";
    const label = displayNameForProjectName(name, get().projects);
    const { pull } = opts;
    const failedText = pull
      ? `Couldn't ${worktree ? "check out" : "duplicate onto"} #${pull.number}`
      : worktree
        ? `Couldn't create a worktree of ${label}`
        : `Failed to duplicate ${label}`;
    const title = pull
      ? `${worktree ? "Checking out" : "Duplicating onto"} #${pull.number}`
      : `Creating ${count} ${noun(count)} of ${label}`;
    // The copy being made finishes; the ones not started yet are skipped.
    let stopRest = false;
    const stopRestAction =
      count > 1
        ? {
            label: "Cancel rest",
            onClick: () => {
              stopRest = true;
            },
          }
        : undefined;
    const toastId = toast.loading(title, {
      description: pull?.title,
      progress: count > 1 ? { step: 0, steps: count } : undefined,
      cancel: stopRestAction,
    });
    const created: string[] = [];
    const createdLocal: string[] = [];
    let stoppedBy: string | undefined;
    // Whether the copy it stopped at was made all the same.
    let stoppedAfter = false;
    // A peer-hosted source clones on that host's background thread (a large copy
    // can outlast the peer dispatch timeout): reserve the copy name, then wait
    // for its `duplicate-done` before moving on. Local sources duplicate inline.
    // Every needed collector is armed up front, before any start call — the peer
    // event tap installs via an async listen(), so arming one just before its
    // start call could still drop a fast duplicate's event.
    const sourceAt = (i: number) => opts.targetsPerCopy?.[i] || name;
    const folderIdAt = (i: number) => opts.folderIds?.[i] || undefined;
    const aboutAt = (i: number) => (opts.abouts?.[i] ?? "").trim() || undefined;
    const labelAt = (i: number) => (opts.labels?.[i] ?? "").trim();
    const reinstallDeps = opts.reinstallDeps ?? false;
    const makeCopy = (i: number, source: string, async: boolean): Promise<string> => {
      if (pull) {
        const [make, start] = worktree
          ? [CheckOutPullRequest, StartCheckOutPullRequest]
          : [DuplicateOntoPullRequest, StartDuplicateOntoPullRequest];
        return (async ? start : make)(source, pull.number, reinstallDeps);
      }
      if (worktree) {
        const make = async ? StartDuplicateWorktreeProject : DuplicateWorktreeProject;
        return make(source, labelAt(i), aboutAt(i), reinstallDeps, folderIdAt(i), opts.issue, opts.from);
      }
      const make = async ? StartDuplicateProject : DuplicateProject;
      return make(
        source,
        labelAt(i),
        aboutAt(i),
        opts.excludeUncommitted ?? false,
        reinstallDeps,
        opts.pullLatest ?? true,
        folderIdAt(i),
      );
    };
    const pending: PendingDuplicate[] = Array.from({ length: count }, (_, i) => ({
      id: ++pendingDuplicateNonce,
      parent: sourceAt(i),
      label: pull ? `#${pull.number}` : labelAt(i),
      worktree,
    }));
    set((s) => ({ pendingDuplicates: [...s.pendingDuplicates, ...pending] }));
    const settlePending = (ids: Set<number>) =>
      set((s) => ({ pendingDuplicates: s.pendingDuplicates.filter((p) => !ids.has(p.id)) }));
    const collectors = new Map<string, ReturnType<typeof collectRemoteDuplicates>>();
    for (let i = 0; i < count; i++) {
      const slug = peerSlugOf(sourceAt(i));
      if (slug && !collectors.has(slug)) collectors.set(slug, collectRemoteDuplicates(slug));
    }
    const someText = (made: number) => `Created ${made} of ${count} ${noun(count)} of ${label}`;
    const toldStopped = (message: string, reason: string) => {
      const there = stoppedAfter || isSetupFailure(message);
      const made = created.length + (there ? 1 : 0);
      const edit = made === 0 && opts.editAgain;
      const [title, options] = stoppedToast({
        message,
        reason,
        there,
        made,
        count,
        someText: someText(made),
        noneText: failedText,
        noun: noun(1),
        action: edit ? { label: "Edit and try again", onClick: edit } : makeOthers(made),
      });
      toast.error(title, { ...options, id: toastId });
    };
    // A host running an older build rejects the async start command; fall back
    // to the synchronous duplicate for the rest of the batch. Matched narrowly
    // (command name + Tauri's unknown-command shape) so real duplicate failures
    // still surface.
    let legacyPeerDuplicate = false;
    const isMissingStartCommand = (err: unknown) => peerLacks("start_duplicate_project", err);
    // Goes on with the request at the first copy that isn't there. Only what the
    // dialogs ask for: another caller has its own use for the copy it wanted.
    const makeOthers = (made: number) => {
      const left = count - made;
      if (left === 0 || !opts.folderIds) return undefined;
      const rest = { ...requestFrom(opts, made), editAgain: undefined };
      if (made > 0) rest.keepSelection = true;
      return { label: makeOthersLabel(left), onClick: () => void get().bulkDuplicate(name, left, rest) };
    };
    try {
      // Create copies one at a time so each can start working the moment it's
      // ready, instead of waiting for the whole batch. After each copy: queue
      // its tasks, refresh so it (with its actions) enters the list, then mark
      // it visited — that mounts its detail and fires the auto-run effect.
      for (let i = 0; i < count; i++) {
        if (stopRest) break;
        if (count > 1) {
          toast.loading(title, {
            id: toastId,
            description: `${noun(1)} ${i + 1} of ${count}`,
            progress: { step: i, steps: count },
            cancel: stopRestAction,
          });
        }
        const source = sourceAt(i);
        const slug = peerSlugOf(source);
        let newName: string | null;
        try {
          if (slug && !legacyPeerDuplicate) {
            try {
              if (worktree && opts.from) await ensureTakesStart(source);
              const earlier = await askedEarlier(slug, folderIdAt(i));
              const prefixed = earlier?.name ?? (await makeCopy(i, source, true));
              rememberAsked(folderIdAt(i), prefixed);
              if (!earlier?.made) await collectors.get(slug)!.wait(prefixed);
              forgetAsked(folderIdAt(i));
              newName = prefixed;
            } catch (err) {
              if (worktree || !isMissingStartCommand(err)) throw err;
              legacyPeerDuplicate = true;
              newName = await makeCopy(i, source, false);
            }
          } else {
            newName = await makeCopy(i, source, false);
          }
        } catch (err) {
          stoppedAfter = await copyIsThere(nameOnceMade(get().projects, source, folderIdAt(i)));
          if (created.length === 0) throw err;
          stoppedBy = err instanceof Error ? err.message : String(err);
          break;
        }
        if (!newName) break;
        const copyName = newName;
        created.push(copyName);
        if (!slug) createdLocal.push(copyName);
        const tasks = tasksPerCopy[i] ?? [];
        if (tasks.length > 0) {
          set((s) => ({
            spawnTasks: {
              ...s.spawnTasks,
              [copyName]: { tasks, nonce: ++spawnTaskNonce },
            },
          }));
        }
        await get().refreshProjects();
        settlePending(new Set([pending[i].id]));
        get().markVisited(copyName);
        opts.onCreated?.(copyName);
        if (created.length === 1 && !opts.keepSelection) set({ selected: copyName, view: "projects" });
      }
      // This Mac's copies go into a folder of its own sidebar layout; a paired
      // machine's into that machine's folders, which every Mac showing it shares.
      const folderName = opts.groupName?.trim();
      const sources = Array.from({ length: count }, (_, i) => sourceAt(i));
      if (folderName && createdLocal.length > 0) {
        try {
          let layout: SidebarLayout = { order: get().sidebarOrder, groups: get().groups };
          let group = groupByName(layout.groups, folderName);
          if (!group) {
            group = { id: crypto.randomUUID(), name: folderName, members: [] };
            // Drop the new folder directly below the local project the copies
            // came from, not at the bottom of the sidebar.
            const anchor = sources.find((s) => !isPeerName(s)) ?? name;
            const atIndex = topLevelIndexOfProject(layout, anchor) + 1;
            layout = addGroupToLayout(layout, group, atIndex);
          }
          for (const copyName of createdLocal) layout = moveIntoGroup(layout, copyName, group.id);
          await get().applySidebarLayout(layout);
        } catch (err) {
          toast.error(`Couldn't add copies to folder: ${err}`);
        }
      }
      if (folderName) await fileCopiesOnHosts(folderName, created, sources);
      if (created.length === 0) {
        toast.error(failedText, { id: toastId });
      } else if (created.length < count && (stoppedBy !== undefined || !stopRest)) {
        toldStopped(stoppedBy ?? "", stoppedBy ?? "");
      } else if (created.length < count) {
        toast.success(someText(created.length), {
          id: toastId,
          description: "The rest were canceled",
          action: makeOthers(created.length),
          duration: CANCELED_TOAST_MS,
        });
      } else if (pull) {
        const copy = created[0];
        toast.success(`#${pull.number} is ready in ${displayNameForProjectName(copy, get().projects)}`, {
          id: toastId,
          description: pull.fromFork ? "It's from a fork, so nothing was installed or trusted for you" : undefined,
          action: { label: "Open", onClick: () => get().selectProject(copy) },
        });
      } else {
        toast.success(
          `Created ${created.length} ${noun(created.length)} of ${label}`,
          { id: toastId },
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const reason = pull
        ? pullError(name, message, "duplicate_onto_pull_request", "continue in a duplicate")
        : message;
      toldStopped(message, reason);
      opts.onFailed?.(reason);
    } finally {
      for (const collector of collectors.values()) collector.dispose();
      settlePending(new Set(pending.map((p) => p.id)));
      set((s) => {
        const i = s.duplicatingNames.indexOf(name);
        if (i < 0) return s;
        const next = s.duplicatingNames.slice();
        next.splice(i, 1);
        return { duplicatingNames: next };
      });
    }
  },

  consumeSpawnTasks: (name) =>
    set((s) => {
      if (!(name in s.spawnTasks)) return s;
      const next = { ...s.spawnTasks };
      delete next[name];
      return { spawnTasks: next };
    }),

  // Queue a task to run in a project and mount it so the auto-run effect fires —
  // the seam the CLI and mobile app use to run a task in a project (fresh copy or
  // already open). Appends when a prior queue hasn't been consumed yet so a
  // second `run` before the effect drains isn't lost; consuming clears the entry.
  queueSpawnTask: (name, task) => {
    set((s) => {
      const existing = s.spawnTasks[name];
      const tasks = existing ? [...existing.tasks, task] : [task];
      return {
        spawnTasks: { ...s.spawnTasks, [name]: { tasks, nonce: ++spawnTaskNonce } },
      };
    });
    get().markVisited(name);
  },

  removeProject: (name) => removeProject(set, get, name, () => RemoveProject(name)),

  removeProjectCascade: (name) =>
    removeProject(set, get, name, () => RemoveProjectCascade(name), { copies: true }),

  removeProjectFromDisk: (name) =>
    removeProject(set, get, name, () => TrashProject(name), { copies: true }),

  // Returns the names actually removed, so callers (e.g. deleteGroup) can tell a
  // partial/no-op run from a complete one.
  removeProjectsBatch: (names) => removeProjects(set, get, names),

  renameProject: (name, label) =>
    setProjectText(
      set,
      get,
      name,
      "label",
      label,
      SetProjectLabel,
      `Failed to rename ${displayNameForProjectName(name, get().projects)}`,
    ),

  setProjectAbout: (name, about) =>
    setProjectText(
      set,
      get,
      name,
      "about",
      about,
      SetProjectAbout,
      `Failed to save the About for ${displayNameForProjectName(name, get().projects)}`,
    ),

  setWorkStatus: async (name, input) => {
    set((s) => ({
      projects: s.projects.map((p) =>
        p.name === name ? { ...p, workStatus: nextWorkStatus(p.workStatus, input, Date.now()) } : p,
      ),
    }));
    try {
      await SetWorkStatus(name, input);
    } catch (err) {
      toast.error(`Failed to set status for ${displayNameForProjectName(name, get().projects)}: ${err}`);
      await get().refreshProjects();
    }
  },

  // The rename dialog shows a failure itself, so it is thrown rather than toasted.
  moveProjectRoot: async (name, newRoot) => {
    await MoveProjectRoot(name, newRoot);
    await get().refreshProjects();
  },

  applySidebarLayout: async (layout) => {
    // A layout arranged before the folders were read has none in it: show them
    // instead of saving it.
    if (!get().foldersRead) {
      await get().rehydrateSidebarLayout();
      if (!get().foldersRead) toast.error("Couldn't read your folders, so this change wasn't saved");
      return;
    }
    // Normalize before committing so a move can't persist an unrepresentable
    // token — e.g. removing a duplicate from a folder leaves it with no loose
    // top-level slot, so reconcile drops the stray token and it nests under its
    // parent again. Idempotent, so a clean drag-drop layout passes through.
    const projects = listedProjects(get().projects);
    const next = reconcile(
      layout,
      topLevelProjectNames(projects),
      projects.map((p) => p.name),
    );
    const prev: SidebarLayout = { order: get().sidebarOrder, groups: get().groups };
    set({ sidebarOrder: next.order, groups: next.groups });
    // Reference may differ even when content matches (e.g. collapse no-op) —
    // update state but skip the persist.
    if (layoutsEqual(prev, next)) return;
    try {
      get().adoptSidebarLayout(
        await persistSidebarLayout(next, prev, layoutNames(projects), projects),
      );
    } catch (err) {
      toast.error(`Failed to save folders: ${err}`);
      await get().rehydrateSidebarLayout();
    }
  },

  // A nested duplicate has no slot in the sidebar layout — it rides with its
  // parent, in project-list order. So its within-parent order lives in the
  // project list itself: move it there, then re-persist the flattened
  // projectOrder the backend reads that order back from.
  reorderDuplicate: async (name, overName) => {
    const projects = get().projects;
    const from = projects.findIndex((p) => p.name === name);
    const to = projects.findIndex((p) => p.name === overName);
    if (from < 0 || to < 0 || from === to) return;
    const next = projects.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    set({ projects: next });
    const layout: SidebarLayout = { order: get().sidebarOrder, groups: get().groups };
    try {
      await saveSettings({ projectOrder: flattenForProjectOrder(layout, next) });
    } catch (err) {
      toast.error(`Failed to save order: ${err}`);
      set({ projects });
    }
  },

  createGroup: async (name, opts = {}) => {
    const trimmed = name.trim() || "New Folder";
    const id = crypto.randomUUID();
    const projects = get().projects;
    const byName = projectsByName(projects);
    const current: SidebarLayout = { order: get().sidebarOrder, groups: get().groups };
    const seeds = (opts.initialMembers ?? [])
      .map((n) => resolveMemberName(projects, n))
      .filter((n): n is string => Boolean(n));
    // Drop the new folder where its first seed sat so it keeps its place
    // instead of landing at the end of the list.
    const atIndex = seeds.length ? projectAnchorIndex(current, byName, seeds[0]) : undefined;
    let next = addGroupToLayout(current, { id, name: trimmed, members: [] }, atIndex);
    for (const seed of seeds) next = moveIntoGroup(next, seed, id);
    await get().applySidebarLayout(next);
  },

  renameGroup: async (id, name) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const current: SidebarLayout = { order: get().sidebarOrder, groups: get().groups };
    await get().applySidebarLayout(renameGroupInLayout(current, id, trimmed));
  },

  // Deleting a folder deletes everything inside it: each member, plus the
  // duplicates of any member original (a duplicate's copy is removed from disk,
  // an original only loses its lpm entry). The now-empty folder is then dropped.
  // keepProjects drops only the folder; its members take its place in the list.
  deleteGroup: async (id, keepProjects = false) => {
    const { groups, projects, removingNames, removingGroups } = get();
    const group = groups.find((g) => g.id === id);
    if (!group || removingGroups.has(id)) return;
    const byName = projectsByName(projects);
    const names = keepProjects
      ? []
      : expandRemovalSet(projects, byName, group.members)
          .map((p) => p.name)
          .filter((n) => !removingNames.has(n));
    set((s) => ({ removingGroups: new Set([...s.removingGroups, id]) }));
    try {
      if (names.length > 0) {
        const removed = await get().removeProjectsBatch(names);
        // A partial removal leaves survivors behind; keep the folder so its
        // contents stay visible rather than silently spilling un-deleted
        // projects to the top level.
        if (removed.length < names.length) return;
      }
      const current: SidebarLayout = { order: get().sidebarOrder, groups: get().groups };
      await get().applySidebarLayout(removeGroupFromLayout(current, id));
    } finally {
      set((s) => ({ removingGroups: new Set([...s.removingGroups].filter((g) => g !== id)) }));
    }
  },

  toggleGroupCollapsed: async (id) => {
    const current: SidebarLayout = { order: get().sidebarOrder, groups: get().groups };
    const group = current.groups.find((g) => g.id === id);
    if (!group) return;
    await get().applySidebarLayout(setGroupCollapsed(current, id, !group.collapsed));
  },

  moveProjectToGroup: async (name, groupId) => {
    await get().moveProjectsToGroup([name], groupId);
  },

  moveProjectsToGroup: async (names, groupId) => {
    const projects = get().projects;
    const byName = projectsByName(projects);
    let layout: SidebarLayout = { order: get().sidebarOrder, groups: get().groups };
    const membership = membershipMap(layout.groups);
    let changed = false;
    for (const name of names) {
      const target = resolveMemberName(projects, name);
      if (!target) continue;
      if (groupId === null) {
        // Only true folder members move out; a loose project would otherwise be
        // detached and re-appended at the end, losing its position.
        if (!membership.has(target)) continue;
        layout = moveOutOfGroup(layout, target, layout.order.length);
      } else {
        layout = moveIntoGroup(layout, target, groupId, dupInsertIndex(layout, byName, target, groupId));
      }
      changed = true;
    }
    if (changed) await get().applySidebarLayout(layout);
  },

  refreshDetached: async () => {
    const seq = ++detachedRefreshSeq;
    try {
      const raw = (await ListDetachedProjects()) as string[] | null;
      if (seq !== detachedRefreshSeq) return;
      const next = new Set<string>(raw ?? []);
      // Every detached project must stay marked visited so the main window (the
      // terminals' owner) keeps its ProjectDetail mounted even when unselected.
      // Windows restored at launch reach the store only through this path — not
      // detachProject — so without this a restored detached window's close would
      // unmount the owner and StopTerminal-kill the project's live PTYs.
      for (const name of next) get().markVisited(name);
      set((s) => {
        if (s.detached.size === next.size && [...s.detached].every((n) => next.has(n))) {
          return s;
        }
        return { detached: next };
      });
    } catch (err) {
      reportError("detached.refresh_failed", err);
    }
  },

  detachProject: async (name) => {
    try {
      await DetachProject(name);
      // Mark visited so the main window keeps this project's ProjectDetail
      // mounted (as the terminals' owner) even when it isn't selected — and so
      // closing the detached window later doesn't unmount + kill the live PTYs
      // the user never selected it inline.
      get().markVisited(name);
      set((s) => {
        if (s.detached.has(name)) return s;
        // Keep the project selected in the main window: the main window stays
        // the owner of its live terminals, and the detached window opens as a
        // co-interactive mirror of them — the project is now live in both.
        return { detached: new Set<string>([...s.detached, name]) };
      });
    } catch (err) {
      toast.error(`Failed to detach ${displayNameForProjectName(name, get().projects)}: ${err}`);
    }
  },

  attachProject: async (name) => {
    try {
      await AttachProject(name);
      set((s) => {
        if (!s.detached.has(name)) return s;
        const next = new Set<string>(s.detached);
        next.delete(name);
        return { detached: next };
      });
    } catch (err) {
      toast.error(`Failed to attach ${displayNameForProjectName(name, get().projects)}: ${err}`);
    }
  },

  focusDetachedProject: async (name) => {
    try {
      return (await FocusDetachedWindow(name)) as boolean;
    } catch (err) {
      reportError("detached.focus_failed", err, { project: name });
      return false;
    }
  },

  reorderActions: async (projectName, layout, before) => {
    const project = get().projects.find((p) => p.name === projectName);
    if (!project) return false;
    const release = get().holdProjectsRefresh();
    try {
      // Position values can collide across groups because the header/
      // footer/menu filter runs after the sort. Display is only touched
      // when an action's group changed, so legacy values like "button"
      // survive a within-group reorder.
      const updates = applyActionsLayoutToStore(set, projectName, project, layout, before);
      return await persistActionsLayoutOrRecover(get, projectName, updates);
    } finally {
      release();
    }
  },

  holdProjectsRefresh: () => holdRefresh(() => get().refreshProjects()),

  applyStructuralOp: async (projectName, op, level) => {
    const context = structuralContext(get, projectName);
    const mutate = (doc: ReturnType<typeof YAML.parseDocument>) => applyOpToDoc(doc, op, context);
    try {
      if (level === "global") await editProjectGlobalDoc(projectName, mutate);
      else if (level === "repo") await editRepoDoc(projectName, mutate);
      else await editProjectDoc(projectName, mutate);
      await get().refreshProjects();
      // The nest is saved by now; a note that can't be cleared is no reason to say otherwise.
      if (op.kind === "nest") {
        await clearLeftoverNotes(get, op.source, level, projectName).catch((err) =>
          reportError("actions.leftover_notes", err, { project: projectName }),
        );
      }
      // An extracted item lands appended; place it at the dropped gap by
      // running the normal reorder (which also sets its header/footer group).
      // Only once it is a top-level action: placing one still in its menu
      // would write an empty button.
      if (op.kind === "extractToTop" && op.group && op.index != null) {
        const project = get().projects.find((p) => p.name === projectName);
        if (project?.actions?.some((action) => action.name === op.child)) {
          const base = buildActionsModel(project.actions, project.zones ?? []).layout;
          const next = applyMove(base, op.child, { group: op.group, index: op.index });
          await get().reorderActions(projectName, next);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      toast.error(`Failed to restructure actions: ${message}`);
      await get().refreshProjects();
    }
  },

  previewReorderActions: (projectName, layout) => {
    const project = get().projects.find((p) => p.name === projectName);
    if (!project) return;
    applyActionsLayoutToStore(set, projectName, project, layout);
  },

  refreshAfterRename: async (newName) => {
    await get().refreshProjects();
    if (newName && newName !== get().selected) set({ selected: newName });
  },
}));

// Called once after `loadSettings()`/`loadGroups()` resolve so the store picks
// up the persisted selection and sidebar folders before the app first renders.
// Keeping this out of the initializer lets the store module import cleanly even
// when settings haven't been loaded yet.
// `groups` is null when they couldn't be read; the sidebar then reads them again
// before it saves anything.
export function hydrateAppStore(groups: GroupsConfig | null): void {
  const last = getSettings().lastSelectedProject ?? null;
  useAppStore.setState({
    selected: last,
    groups: groups?.groups ?? [],
    sidebarOrder: getSettings().sidebarOrder ?? [],
    foldersRead: groups !== null,
  });
}
