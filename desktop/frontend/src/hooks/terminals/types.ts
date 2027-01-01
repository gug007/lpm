import { type RefObject } from "react";
import { type AdoptedTabOpts, type AppTabSeed, type CloseReach, type PaneNode, type PaneLeaf, type PullTabSeed, type SplitDirection, type TerminalInstance } from "../../paneTree";
import { type PersistedHistoryEntry } from "../../terminals";
import { type TerminalMemoryRef } from "../../terminalMemory";
import type { SessionAccount } from "../../accountTools";
import type { LaunchMode } from "../../agentLaunchMode";
import type { ModelPick } from "../../agentModelSwitch";
import type { SavedLayoutNode } from "../../savedLayouts";
import type { FilesAsk } from "../../store/filesFocus";
import type { HandoffTarget } from "../../sessionHandoff";
import type { PaneEdge } from "../../paneMoves";
import type { RestoringTabs } from "./restoringTabs";

export interface TerminalStartOpts {
  configName?: string;
  cwd?: string;
  env?: Record<string, string>;
  actionName?: string;
  reuse?: boolean;
  emoji?: string;
  color?: string;
  // Submitted into the terminal after `cmd`, once the launched program goes
  // quiet — e.g. an initial task for an AI agent started by `cmd`. A string is
  // a text prompt; an array is ordered paste parts (text runs and image paths).
  prompt?: string | string[];
  // Persisted restore identity for the new tab (fork-into-copy): on restart the
  // tab relaunches with resumeCmd instead of re-running `cmd` (which would fork
  // again). Ignored on the configName path — the backend owns those cmds.
  startCmd?: string;
  resumeCmd?: string;
  // The lpm-memory session the new tab inherits (a forked conversation keeps
  // writing to the session it was already working under).
  memory?: TerminalMemoryRef;
  // Starts the agent `cmd` launches on this model and level (Run in duplicates
  // racing models), as session-only flags.
  launchModel?: ModelPick;
  // Starts it in this permission mode, in place of the one `cmd` names.
  launchMode?: LaunchMode;
  // A scheduled job's terminal: stays on the project's fixed Claude account.
  fixedAccount?: boolean;
  // The account picked for this session alone, whatever the project uses. It
  // always gets a new tab: one already open runs on an account of its own.
  account?: SessionAccount;
  // Opened for someone else (a phone): added behind the tab in view, which stays.
  background?: boolean;
  // The pane the tab opens in; the focused one when unset or gone.
  paneId?: string;
  // A plain terminal's shell (shells.ts); unset, the login shell agents use.
  shell?: string;
}

// The tab a command runs in: a new one, or the open one its action reuses.
export interface StartedTab {
  id: string;
  reused: boolean;
  // A reused tab whose last run is still going: it was only sent the prompt.
  busy?: boolean;
}

// The tab a fork opened in.
export interface ForkedTab {
  id: string;
  label: string;
  historyKey: string;
}

export interface UseTerminalsResult {
  tree: PaneNode | null;
  // The same tree, current between renders, and what replaces it.
  treeRef: RefObject<PaneNode | null>;
  applyTree: (next: PaneNode | null, focus?: string | null) => void;
  focusedPaneId: string | null;
  // Settles once the saved tabs are back; until then `tree` is not the real one.
  restoreSettled: RefObject<Promise<void>>;
  // The saved tabs on their way back; null once they are, or with none saved.
  restoring: RestoringTabs | null;
  // `typed`: a command left at the new shell's prompt, not run.
  createTerminal: (background?: boolean, shell?: string, typed?: string) => Promise<void>;
  // Undefined when no terminal could start.
  createTerminalWithCmd: (label: string, cmd: string, opts?: TerminalStartOpts) => Promise<StartedTab | undefined>;
  adoptTerminal: (
    id: string,
    label?: string,
    opts?: AdoptedTabOpts,
  ) => Promise<void>;
  // A tab moved here from another project, and one of ours sent to `dest`.
  takeInTerminal: (tab: TerminalInstance, root: string) => Promise<void>;
  moveTerminalOut: (termId: string, dest: string) => Promise<void>;
  // The tab it runs in, unless none could start; `prompt` is what it's asked next.
  resumeFromHistory: (entry: PersistedHistoryEntry, background?: boolean, prompt?: string) => Promise<string | undefined>;
  // The same, in the tab that has the chat open when one does.
  continueChat: (entry: PersistedHistoryEntry, background?: boolean, prompt?: string) => Promise<string | undefined>;
  // Null when it couldn't start.
  forkTerminal: (
    paneId: string,
    termId: string,
    at?: string,
    draft?: string,
    prompt?: string | string[],
  ) => Promise<ForkedTab | null | void>;
  forkTerminalIntoCopy: (paneId: string, termId: string, at?: string) => Promise<void>;
  addTerminalToPane: (paneId: string, shell?: string) => Promise<void>;
  addBrowserToPane: (paneId?: string, url?: string, label?: string) => void;
  addMemoryToPane: (paneId?: string) => void;
  addToolkitToPane: (paneId?: string) => void;
  addFilesToPane: (paneId?: string) => void;
  addAutomationsToPane: (paneId?: string) => void;
  addCommandsToPane: (paneId?: string) => void;
  addTodosToPane: (paneId?: string) => void;
  addNotesToPane: (paneId?: string) => void;
  addPullsToPane: (paneId?: string) => void;
  openAutomationsTab: () => Promise<void>;
  openCommandsTab: () => Promise<void>;
  openToolkitTab: () => Promise<void>;
  openTodosTab: () => Promise<void>;
  openNotesTab: () => Promise<void>;
  openPullsTab: () => Promise<void>;
  openFilesTab: (ask: FilesAsk) => Promise<void>;
  // Show a page of one of the project's servers, in the tab already on it or a new one.
  // With `exact`, only a tab already on that very page counts.
  openBrowserTab: (url: string, label?: string, paneId?: string, exact?: boolean) => Promise<void>;
  // Show an action's app, in the tab already on it or a new one.
  openAppTab: (seed: AppTabSeed, paneId?: string) => Promise<void>;
  // Show a pull request's changes, in the tab already on it or a new one.
  openPullTab: (seed: PullTabSeed, paneId: string) => void;
  closeTerminal: (paneId: string, tabIdx: number) => void;
  unpinAndClose: (termId: string) => void;
  // Start a terminal whose process has ended again in its own tab.
  restartTerminal: (terminalId: string) => Promise<void>;
  // Run the agent of a tab again there, with the same chat, though it still runs.
  restartAgent: (terminalId: string, agent: string) => void;
  // Continue a Claude tab's conversation on another Claude account.
  switchClaudeAccount: (terminalId: string, account: string, accountLabel?: string) => Promise<void>;
  // Continue a Claude tab's session on another computer, or bring one here.
  continueSessionOn: (terminalId: string, target: HandoffTarget) => Promise<boolean>;
  closeOtherTerminals: (paneId: string, tabIdx: number, reach?: CloseReach) => void;
  // Takes back a close that waits for the tab's agent to finish.
  keepOpen: (termId: string) => void;
  focusTerminal: (paneId: string, tabIdx: number) => void;
  focusAdjacentPaneItem: (paneId: string, delta: 1 | -1, serviceNames: string[]) => void;
  focusService: (paneId: string, serviceName: string) => void;
  renameTerminal: (
    paneId: string,
    tabIdx: number,
    label: string,
    emoji?: string,
  ) => void;
  restoreSessionTitle: (paneId: string, tabIdx: number) => void;
  toggleTabPinned: (paneId: string, tabIdx: number) => void;
  reorderTerminals: (paneId: string, order: string[]) => void;
  remoteCloseTerminal: (termId: string) => void;
  remoteForkTerminal: (termId: string, at?: string) => void;
  remoteForkIntoCopy: (termId: string, at?: string) => void;
  remoteCloseOthers: (termId: string) => void;
  closeIdleTabs: (termIds: string[]) => Promise<void>;
  remoteCloseWhenDone: (termId: string) => void;
  remoteCloseOthersWhenDone: (termId: string) => void;
  remoteKeepOpen: (termId: string) => void;
  removeAdoptedTerminal: (termId: string) => void;
  remoteRenameTerminal: (termId: string, label: string, emoji?: string) => void;
  remoteRestoreTitle: (termId: string) => void;
  remoteTogglePin: (termId: string) => void;
  remoteReorderTerminals: (order: string[]) => void;
  moveTerminal: (fromPaneId: string, termId: string, toPaneId: string, toIdx?: number) => void;
  moveTerminalToNewPane: (fromPaneId: string, termId: string, targetPaneId: string, edge: PaneEdge) => void;
  splitPane: (paneId: string, direction: SplitDirection) => Promise<void>;
  // Opens a saved layout's panes; what is already open moves into its first.
  applyLayout: (root: SavedLayoutNode) => Promise<void>;
  // The panes on screen as a layout to save; null with nothing open.
  captureLayout: () => SavedLayoutNode | null;
  closePane: (paneId: string) => void;
  setRatio: (path: number[], ratio: number) => void;
  // Shares the row or column of the split at `path` evenly between its panes.
  evenOut: (path: number[]) => void;
  focusPane: (paneId: string) => void;
  ensureRootPane: (initialServiceName?: string) => Promise<void>;
  getFocusedPane: () => PaneLeaf | null;
  getPane: (paneId: string) => PaneLeaf | null;
  // Records that an lpm-memory invocation went into a terminal. `session` is
  // null for the bare "remember this conversation" form, whose slug the agent
  // hasn't chosen yet.
  noteTerminalMemory: (terminalId: string, session: string | null) => void;
  detachTerminalMemory: (terminalId: string) => void;
}
