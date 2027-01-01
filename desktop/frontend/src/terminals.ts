import { LoadTerminals, SaveTerminals } from "../bridge/commands";
import { main } from "../bridge/models";
import type { AgentSessionRef } from "./agentSession";
import type { SessionTitleSource, TabFork, TerminalInstance } from "./paneTree";
import { disambiguateLabelAgainst } from "./terminalLabels";
import type { TerminalMemoryRef } from "./terminalMemory";

export interface PersistedTab {
  label: string;
  sessionTitle?: string;
  sessionTitleId?: string;
  sessionTitleSource?: SessionTitleSource;
  // Stable per-terminal id for message-history scoping; survives restart.
  historyKey?: string;
  // The lpm-memory session the tab was last given.
  memory?: TerminalMemoryRef;
  startCmd?: string;
  resumeCmd?: string;
  // Its agent was quit: restore opens a plain shell (see TerminalInstance).
  agentEnded?: boolean;
  // Its agent reports to lpm (see TerminalInstance).
  agentReports?: boolean;
  actionName?: string;
  // A plain terminal's shell (see TerminalInstance).
  shell?: string;
  // The folder a tab moved from another project keeps (see TerminalInstance).
  cwd?: string;
  pinned?: boolean;
  emoji?: string;
  color?: string;
  // Live pty id. Two cases store it, both a pty a peer owns rather than us:
  //   - a peer-adopted tab on this host — an unmarked local id — so restore can
  //     re-adopt the running pty and a later peer-close can find and drop it;
  //   - a PEER terminal (client side), whose pty lives on the other machine and
  //     survives our restart, so restore can adopt the running session instead
  //     of relaunching it — a peer-marked id.
  // Our own local ids go in `keptId` instead.
  id?: string;
  // The tab's own terminal, which the terminal host may have kept running while
  // lpm was closed; restore takes it back when it has (keptTerminals.ts).
  keptId?: string;
  // The conversation its agent reported, which stays true for as long as its
  // terminal runs. OpenCode's is known no other way (agentSession.ts).
  agentSession?: AgentSessionRef;
  // A peer terminal the host opened, not this Mac (see TerminalInstance).
  fromHost?: boolean;
  // A peer opened it here and leaves bringing it back to us (see TerminalInstance).
  restoreHere?: boolean;
  forkOf?: TabFork;
  // A tab with no terminal, put back by a restore after a reload (pageTabs.ts).
  // Never on disk.
  page?: TerminalInstance;
}

// Mirrors the Go binding (main.PaneNode) so it round-trips through the
// binding layer without type contortions.
export interface PersistedPaneNode {
  kind: string;
  // leaf
  tabs?: PersistedTab[];
  activeTabIdx?: number;
  activeServiceName?: string;
  holdsServices?: boolean;
  // split
  direction?: string;
  ratio?: number;
  a?: PersistedPaneNode;
  b?: PersistedPaneNode;
}

// Legacy terminal entry — kept only so `useTerminals` can migrate old
// persisted data into the new pane tree model on load.
export interface PersistedTerminalEntry {
  label: string;
  startCmd?: string;
  resumeCmd?: string;
}

export interface PersistedHistoryEntry {
  label: string;
  sessionTitle?: string;
  sessionTitleId?: string;
  sessionTitleSource?: SessionTitleSource;
  startCmd?: string;
  resumeCmd: string;
  actionName?: string;
  closedAt: number;
}

export interface ProjectTerminalState {
  detailView: string;
  activeTab?: string;
  panes?: PersistedPaneNode;
  focusedPanePath?: number[];
  // Legacy field — read on load for migration, never written back.
  terminals?: PersistedTerminalEntry[];
  history?: PersistedHistoryEntry[];
  // Row keys the user removed from the resume list. The transcripts stay on
  // disk and keep being listed, so hiding has to be remembered here.
  hiddenSessions?: string[];
}

export const TERMINAL_HISTORY_CAP = 20;
export const HIDDEN_SESSIONS_CAP = 500;

// Reserved projectName for the global terminals pane tree. Mirrors
// GlobalProjectName in internal/config — both must stay in sync.
export const GLOBAL_TERMINALS_KEY = "__global__";
export const GLOBAL_TERMINALS_LABEL = "Terminals";

export interface TerminalsConfig {
  projects: Record<string, ProjectTerminalState>;
}

let cached: TerminalsConfig = { projects: {} };

const changeListeners = new Set<() => void>();

// Lets a view re-read the cache when another code path writes it — a tab closed
// behind the undo toast files its resume entry long after the view last read.
export function subscribeTerminalsChanged(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

function notifyTerminalsChanged(): void {
  for (const listener of changeListeners) listener();
}

export async function loadTerminals(): Promise<TerminalsConfig> {
  try {
    const c = await LoadTerminals();
    cached = c?.projects ? c : { projects: {} };
  } catch {
    cached = { projects: {} };
  }
  return cached;
}

export function getProjectTerminals(projectName: string): ProjectTerminalState {
  return cached.projects[projectName] ?? { detailView: "terminal" };
}

// Seeds the terminal count before the async restore reifies the tree.
// Without this, callers fall back to the legacy `terminals[]` field and
// miss new-format data.
export function countPersistedTabs(node: PersistedPaneNode | undefined): number {
  if (!node) return 0;
  if (node.kind === "leaf") return node.tabs?.length ?? 0;
  return countPersistedTabs(node.a) + countPersistedTabs(node.b);
}

/** How many terminals the project's saved tabs have. */
export function countSavedTerminals(projectName: string): number {
  const { panes, terminals } = getProjectTerminals(projectName);
  return countPersistedTabs(panes) || (terminals?.length ?? 0);
}

export async function saveProjectTerminals(
  projectName: string,
  state: ProjectTerminalState,
): Promise<void> {
  cached = {
    ...cached,
    projects: { ...cached.projects, [projectName]: state },
  };
  notifyTerminalsChanged();
  await SaveTerminals(main.TerminalsConfig.createFrom(cached));
}

// Stages a change in memory so a follow-up persist() in the same code
// path flushes it alongside its own write instead of two back-to-back.
export function updateProjectTerminalsCache(
  projectName: string,
  next: ProjectTerminalState,
): void {
  cached = {
    ...cached,
    projects: { ...cached.projects, [projectName]: next },
  };
  notifyTerminalsChanged();
}

// The backend deletes the persisted entry when it removes the project; this
// drops it from the in-memory cache so the next saveProjectTerminals call
// doesn't write it back.
export function forgetProjectTerminals(projectName: string): void {
  if (!(projectName in cached.projects)) return;
  const { [projectName]: _removed, ...rest } = cached.projects;
  cached = { ...cached, projects: rest };
}

function appendTabToPersistedTree(
  node: PersistedPaneNode | undefined,
  tab: PersistedTab,
): PersistedPaneNode {
  if (!node) return { kind: "leaf", tabs: [tab], activeTabIdx: 0 };
  if (node.kind === "leaf") return { ...node, tabs: [...(node.tabs ?? []), tab] };
  return { ...node, a: appendTabToPersistedTree(node.a, tab) };
}

// The smallest free "Terminal N" over the parked tabs — the persisted-tree twin
// of pickTerminalLabel. Counting instead would reuse a number left in place by
// an earlier removal, putting two "Terminal 33" tabs in one project.
function pickParkedTerminalLabel(tabs: PersistedTab[]): string {
  const used = new Set<number>();
  for (const t of tabs) {
    const match = /^Terminal (\d+)$/.exec(t.label);
    if (match) used.add(parseInt(match[1], 10));
  }
  let n = 1;
  while (used.has(n)) n++;
  return `Terminal ${n}`;
}

// Park a tab in a project's persisted tree while it isn't mounted, so it shows
// up when the host opens the project. The label is made unique against the tabs
// already parked there, and a generic one is filled in when none is given. The
// tab keeps its pty `id`: the pty belongs to the peer and outlives the park, so
// opening the project re-adopts it and a peer-close can still find it.
export async function appendPersistedTab(
  projectName: string,
  tab: PersistedTab,
): Promise<void> {
  const state = getProjectTerminals(projectName);
  const existing = collectPersistedTabs(state.panes);
  const label = tab.label
    ? disambiguateLabelAgainst(tab.label, existing.map((t) => t.label))
    : pickParkedTerminalLabel(existing);
  const panes = appendTabToPersistedTree(state.panes, { ...tab, label });
  await saveProjectTerminals(projectName, { ...state, panes, terminals: undefined });
}

function removeTabByIdFromTree(
  node: PersistedPaneNode,
  id: string,
): { node: PersistedPaneNode | undefined; removed: boolean } {
  if (node.kind === "leaf") {
    const tabs = node.tabs ?? [];
    const idx = tabs.findIndex((t) => t.id === id);
    if (idx === -1) return { node, removed: false };
    const nextTabs = tabs.filter((_, i) => i !== idx);
    if (nextTabs.length === 0 && !node.activeServiceName) return { node: undefined, removed: true };
    const activeTabIdx = Math.max(0, Math.min(node.activeTabIdx ?? 0, nextTabs.length - 1));
    return { node: { ...node, tabs: nextTabs, activeTabIdx }, removed: true };
  }
  const a = node.a ? removeTabByIdFromTree(node.a, id) : { node: undefined, removed: false };
  if (a.removed) return { node: a.node ? { ...node, a: a.node } : node.b, removed: true };
  const b = node.b ? removeTabByIdFromTree(node.b, id) : { node: undefined, removed: false };
  if (b.removed) return { node: b.node ? { ...node, b: b.node } : node.a, removed: true };
  return { node, removed: false };
}

// Inverse of appendPersistedTab: drop the parked tab carrying `id` from whichever
// project's persisted tree holds it (collapsing an emptied split). Returns
// whether a tab was removed — false means no parked tab matched (it may be live
// in a mounted project, or unknown). Only peer-parked tabs carry an id, so at
// most one match exists.
export function removePersistedTabById(id: string): boolean {
  for (const [projectName, state] of Object.entries(cached.projects)) {
    if (!state.panes) continue;
    const result = removeTabByIdFromTree(state.panes, id);
    if (result.removed) {
      void saveProjectTerminals(projectName, {
        ...state,
        panes: result.node,
        terminals: undefined,
      });
      return true;
    }
  }
  return false;
}

export function collectPersistedTabs(
  node: PersistedPaneNode | undefined,
): PersistedTab[] {
  if (!node) return [];
  if (node.kind === "leaf") return node.tabs ?? [];
  return [...collectPersistedTabs(node.a), ...collectPersistedTabs(node.b)];
}

// Records tabs that couldn't be relaunched into the resume history. Closing a
// tab is otherwise the only thing that files a session there, so a tab that
// vanished on restore would leave its session with no way back — the one case
// where the history matters most. The in-memory cache updates synchronously so
// a caller can refresh the list without awaiting the disk write.
export function rememberLostSessions(
  projectName: string,
  tabs: PersistedTab[],
): Promise<void> {
  const resumable = tabs.filter((t) => t.resumeCmd);
  if (resumable.length === 0) return Promise.resolve();
  let state = getProjectTerminals(projectName);
  const closedAt = Date.now();
  for (const t of resumable) {
    state = appendHistoryEntry(state, {
      label: t.label,
      sessionTitle: t.sessionTitle,
      sessionTitleId: t.sessionTitleId,
      sessionTitleSource: t.sessionTitleSource,
      startCmd: t.startCmd,
      resumeCmd: t.resumeCmd!,
      actionName: t.actionName,
      closedAt,
    });
  }
  return saveProjectTerminals(projectName, state);
}

export function appendHistoryEntry(
  state: ProjectTerminalState,
  entry: PersistedHistoryEntry,
): ProjectTerminalState {
  const existing = state.history ?? [];
  const filtered = existing.filter((h) => h.resumeCmd !== entry.resumeCmd);
  const next = [entry, ...filtered].slice(0, TERMINAL_HISTORY_CAP);
  return { ...state, history: next };
}

export function removeHistoryEntry(
  state: ProjectTerminalState,
  resumeCmd: string,
): ProjectTerminalState {
  const existing = state.history ?? [];
  const next = existing.filter((h) => h.resumeCmd !== resumeCmd);
  if (next.length === existing.length) return state;
  return { ...state, history: next };
}

export function hideSession(state: ProjectTerminalState, key: string): ProjectTerminalState {
  const existing = state.hiddenSessions ?? [];
  const filtered = existing.filter((k) => k !== key);
  const next = [key, ...filtered].slice(0, HIDDEN_SESSIONS_CAP);
  return { ...state, hiddenSessions: next };
}

export function clearHiddenSessions(state: ProjectTerminalState): ProjectTerminalState {
  if ((state.hiddenSessions ?? []).length === 0) return state;
  return { ...state, hiddenSessions: [] };
}
