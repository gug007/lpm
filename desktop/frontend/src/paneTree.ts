import type { AgentSessionRef } from "./agentSession";
import type { TerminalMemoryRef } from "./terminalMemory";
import { evenRunAround, evenRunAt, mapAt, nodeAt } from "./paneRuns";

export type SplitDirection = "row" | "col";

// Sentinel stored in `PaneLeaf.activeServiceName` when the primary pane is
// displaying every service side-by-side. Reserved — a service with this
// literal name collides.
export const ALL_SERVICES = "__lpm_all__";

/** Who named the tab: its agent's conversation, the user, or the computer it runs on. */
export type SessionTitleSource = "vendor" | "manual" | "host";

// Where a forked session came from: the tab's name at the time and when.
export interface TabFork {
  label: string;
  at: number;
  /** The tab it was forked from, by its history key. */
  tab?: string;
  /** The session it branched from. */
  from?: string;
  /** The entry of that session whose turn the fork ends with; absent for a whole fork. */
  cut?: string;
  /** Its number among the forks of that conversation (forkNumbers.ts). Absent on
   *  one made before forks were numbered. */
  n?: number;
  /** The conversation the number counts for. */
  root?: string;
  /** What was first asked in it, which it's named after: in which session, and
   *  what its agent called the conversation then. */
  asked?: { title: string; session: string; over?: string };
}

const FORK_SUFFIX = " · fork";

export interface TerminalInstance {
  id: string;
  label: string;
  // Conversation title resolved from a Claude/Codex session id. The action or
  // user-defined label stays intact as a fallback while metadata is pending.
  sessionTitle?: string;
  sessionTitleId?: string;
  sessionTitleSource?: SessionTitleSource;
  // Live agent identity reported by the agent's SessionStart hook. Restored
  // tabs can fall back to parsing resumeCmd until their next live event.
  agentSession?: AgentSessionRef;
  // Stable per-terminal identity for message-history scoping. Unlike `id` (a
  // live PTY id regenerated on every restart), this is persisted, so a terminal
  // keeps its own "This terminal" history across restarts without bleeding into
  // other terminals that merely share a label. Absent on non-terminal
  // (browser/review) tabs.
  historyKey?: string;
  // The lpm-memory session this terminal is working under, set when an
  // invocation is sent into it and kept until the user detaches. Persisted: the
  // agent resumes into the same session after a restart, so the badge must too.
  memory?: TerminalMemoryRef;
  startCmd?: string;
  resumeCmd?: string;
  // The agent behind resumeCmd was quit and the tab is a plain shell again, so
  // a restart opens the shell instead of bringing the agent back. resumeCmd is
  // kept so a closed tab still files the conversation under past sessions.
  agentEnded?: boolean;
  // Its agent has told lpm what it is doing, so having nothing to say means it
  // is idle. Kept while the terminal lives; a fresh one has yet to say.
  agentReports?: boolean;
  // The agent a command typed into this tab as it opened launches, until the
  // agent names its conversation; some never do. Not kept over a restart, which
  // brings back a shell.
  launchedCli?: string;
  // That command itself, whose options go into resumeCmd once the agent names
  // its conversation. Not kept over a restart either.
  launchedCmd?: string;
  actionName?: string;
  // The shell a plain terminal asked for (shells.ts), asked for again on a
  // restart. Absent: the login shell, which agent and action tabs always use.
  shell?: string;
  // A tab moved here from another project keeps working in the folder it
  // started in, and a restart opens it there (tabMove.ts). Absent: the root.
  cwd?: string;
  pinned?: boolean;
  // Closes by itself, or along with the rest of its pane, once its agents are
  // done (useCloseWhenDone). Not kept over a restart, which ends them anyway.
  closeWhenDone?: "tab" | "pane";
  // Custom emoji shown as the tab icon (in place of the terminal icon).
  // Inherited from the action that launched the terminal.
  emoji?: string;
  // Accent color tinting the tab label. Inherited from the action that
  // launched the terminal (a named accent or any CSS color).
  color?: string;
  // This tab wraps a pty owned by a peer machine, which outlives this app. Its
  // `id` therefore has to persist: restore re-adopts the running session instead
  // of relaunching it, and a close arriving from the peer can still find the tab.
  peerAdopted?: boolean;
  // A peer terminal this Mac opened a tab for only because the host had it —
  // started there, from a phone or from another Mac — rather than started from
  // here. The host relaunches it after a restart, so this Mac must not.
  fromHost?: boolean;
  // The agent CLI the host launches this tab with. The command itself stays
  // there, so without this the tab reads as a shell.
  hostCli?: string;
  // Host side, with peerAdopted: the Mac that opened this tab here leaves
  // bringing it back after a restart to this Mac, which restores it in place,
  // under its name, like a tab of its own. One that didn't say so relaunches it
  // itself, and restoring it here as well would run it twice.
  restoreHere?: boolean;
  // Set on a tab forked from another one. The fork keeps reading as one after
  // the agent's conversation title, which the fork shares, takes over the label.
  forkOf?: TabFork;
  // The number a peer host shows on a fork, whose `forkOf` stays there.
  hostFork?: number;
  // Absent == terminal; the other kinds render in-pane views without a PTY.
  kind?: "terminal" | "browser" | "memory" | "toolkit" | "files" | "automations" | "commands" | "todos" | "notes" | "pulls" | "pull" | "app";
  // The pull request a "pull" tab shows the changes of.
  pull?: PullTabSeed;
}

export interface PullTabSeed {
  number: number;
  title: string;
  url: string;
}

// What an app tab takes from the action it shows.
export interface AppTabSeed {
  actionName: string;
  label: string;
  emoji?: string;
  color?: string;
}

// What another Mac says about a tab it opened on this one, which adopts it.
export interface AdoptedTabOpts {
  startCmd?: string;
  resumeCmd?: string;
  actionName?: string;
  emoji?: string;
  color?: string;
  restoreHere?: boolean;
  sessionTitleSource?: SessionTitleSource;
}

// True for real PTY-backed terminal tabs (the default kind). Browser and review
// tabs have no terminal, so they skip PTY status handling and persistence.
export function isTerminalTab(t: TerminalInstance): boolean {
  return t.kind === undefined || t.kind === "terminal";
}

export interface PaneLeaf {
  kind: "leaf";
  id: string;
  tabs: TerminalInstance[];
  activeTabIdx: number;
  // When set (and the service still exists), the pane displays this
  // service's log instead of the interactive terminal at activeTabIdx.
  // Services are only actually rendered on one leaf (servicesPaneId); other
  // leaves ignore this field.
  activeServiceName?: string;
  // Shows the services in place of the first leaf, for a layout that puts the
  // logs beside the agent.
  holdsServices?: boolean;
}

export interface PaneSplit {
  kind: "split";
  direction: SplitDirection;
  ratio: number;
  a: PaneNode;
  b: PaneNode;
}

export type PaneNode = PaneLeaf | PaneSplit;

export function makePaneLeaf(id: string, tabs: TerminalInstance[], activeTabIdx = 0): PaneLeaf {
  return { kind: "leaf", id, tabs, activeTabIdx };
}

export function makeTerminal(
  id: string,
  label: string,
  opts?: {
    sessionTitle?: string;
    sessionTitleId?: string;
    sessionTitleSource?: SessionTitleSource;
    agentSession?: AgentSessionRef;
    startCmd?: string;
    resumeCmd?: string;
    agentEnded?: boolean;
    agentReports?: boolean;
    launchedCli?: string;
    launchedCmd?: string;
    actionName?: string;
    shell?: string;
    cwd?: string;
    pinned?: boolean;
    emoji?: string;
    color?: string;
    historyKey?: string;
    memory?: TerminalMemoryRef;
    peerAdopted?: boolean;
    fromHost?: boolean;
    hostCli?: string;
    hostFork?: number;
    restoreHere?: boolean;
    forkOf?: TabFork;
  },
): TerminalInstance {
  return {
    id,
    label,
    ...(opts?.sessionTitle ? { sessionTitle: opts.sessionTitle } : {}),
    ...(opts?.sessionTitleId ? { sessionTitleId: opts.sessionTitleId } : {}),
    ...(opts?.sessionTitleSource ? { sessionTitleSource: opts.sessionTitleSource } : {}),
    ...(opts?.agentSession ? { agentSession: opts.agentSession } : {}),
    historyKey: opts?.historyKey ?? crypto.randomUUID(),
    ...(opts?.memory ? { memory: opts.memory } : {}),
    ...(opts?.startCmd ? { startCmd: opts.startCmd } : {}),
    ...(opts?.resumeCmd ? { resumeCmd: opts.resumeCmd } : {}),
    ...(opts?.agentEnded ? { agentEnded: true } : {}),
    ...(opts?.agentReports ? { agentReports: true } : {}),
    ...(opts?.launchedCli ? { launchedCli: opts.launchedCli } : {}),
    ...(opts?.launchedCmd ? { launchedCmd: opts.launchedCmd } : {}),
    ...(opts?.actionName ? { actionName: opts.actionName } : {}),
    ...(opts?.shell ? { shell: opts.shell } : {}),
    ...(opts?.cwd ? { cwd: opts.cwd } : {}),
    ...(opts?.pinned ? { pinned: true } : {}),
    ...(opts?.emoji ? { emoji: opts.emoji } : {}),
    ...(opts?.color ? { color: opts.color } : {}),
    ...(opts?.peerAdopted ? { peerAdopted: true } : {}),
    ...(opts?.fromHost ? { fromHost: true } : {}),
    ...(opts?.hostCli ? { hostCli: opts.hostCli } : {}),
    ...(opts?.hostFork ? { hostFork: opts.hostFork } : {}),
    ...(opts?.restoreHere ? { restoreHere: true } : {}),
    ...(opts?.forkOf ? { forkOf: opts.forkOf } : {}),
  };
}

export function terminalDisplayLabel(t: TerminalInstance): string {
  if (!followsAgentTitle(t)) return t.label;
  if (!t.sessionTitle) return t.label;
  return t.forkOf ? `${t.sessionTitle}${forkSuffix(t.forkOf.n)}` : t.sessionTitle;
}

// The name a fork launches under: its source's name, marked as a fork once.
export function forkLabel(label: string, n?: number): string {
  return `${withoutForkSuffix(label)}${forkSuffix(n)}`;
}

function forkSuffix(n = 1): string {
  return n > 1 ? `${FORK_SUFFIX} ${n}` : FORK_SUFFIX;
}

// What renaming a tab starts from. A fork's mark stays whatever it is called.
export function tabNameToEdit(t: TerminalInstance): string {
  return t.forkOf ? withoutForkSuffix(terminalDisplayLabel(t)) : terminalDisplayLabel(t);
}

// The name on its own, for where the fork's mark stands in front of it.
export function withoutForkSuffix(label: string): string {
  const at = label.lastIndexOf(FORK_SUFFIX);
  return at >= 0 && /^( \d+)?$/.test(label.slice(at + FORK_SUFFIX.length)) ? label.slice(0, at) : label;
}

// False once the user names a tab themselves — their label outranks whatever
// the agent calls the conversation, and stays put — and for a tab that goes by
// the name another computer gives it.
export function followsAgentTitle(t: TerminalInstance): boolean {
  return t.sessionTitleSource !== "manual" && t.sessionTitleSource !== "host";
}

// The name a tab launched under, once a conversation title or a rename has
// taken its place on the strip. Only action tabs qualify: that a tab started as
// "Terminal 3" says nothing, that it started as "Review PR" says where it came
// from. A rename overwrites the launch label, so those fall back to the action
// itself — the one piece of the origin a rename can't erase.
export function terminalOriginLabel(t: TerminalInstance): string | undefined {
  if (!t.actionName) return undefined;
  const original = (followsAgentTitle(t) ? withoutForkSuffix(t.label).trim() : "") || t.actionName;
  return original !== terminalDisplayLabel(t) ? original : undefined;
}

export function applyManualTerminalRename(
  terminal: TerminalInstance,
  label: string,
  emoji?: string,
): TerminalInstance {
  // The rename dialog opens prefilled with the displayed session title, so
  // submitting it unchanged is not a rename — freezing the tab to "manual"
  // there would silently opt it out of every later title with no way back.
  // undefined emoji => caller isn't editing it; "" clears it.
  const emojiPatch = emoji !== undefined ? { emoji: emoji || undefined } : {};
  if (label === terminalDisplayLabel(terminal) || label === tabNameToEdit(terminal)) {
    return { ...terminal, ...emojiPatch };
  }
  return {
    ...terminal,
    label,
    sessionTitle: undefined,
    sessionTitleId: undefined,
    sessionTitleSource: "manual",
    ...emojiPatch,
  };
}

// Drops a manual name so the tab follows its agent conversation again. The
// label stays as the fallback shown until the next title resolves.
export function clearManualTerminalTitle(
  terminal: TerminalInstance,
): TerminalInstance {
  if (followsAgentTitle(terminal)) return terminal;
  const { sessionTitleSource: _source, ...rest } = terminal;
  return rest;
}

export function makeBrowser(id: string, label = "Browser"): TerminalInstance {
  return { id, label, kind: "browser" };
}

export function makeMemory(id: string, label = "Memory"): TerminalInstance {
  return { id, label, kind: "memory" };
}

/** @deprecated Agent setup is going away in a future release, so don't build on it. */
export function makeToolkit(id: string, label = "Agent setup"): TerminalInstance {
  return { id, label, kind: "toolkit" };
}

export function makeFiles(id: string, label = "Files"): TerminalInstance {
  return { id, label, kind: "files" };
}

export function makeAutomations(id: string, label = "Automations"): TerminalInstance {
  return { id, label, kind: "automations" };
}

export function makeCommands(id: string, label = "Skills"): TerminalInstance {
  return { id, label, kind: "commands" };
}

export function makeTodos(id: string, label = "To-dos"): TerminalInstance {
  return { id, label, kind: "todos" };
}

export function makeNotes(id: string, label = "Notes"): TerminalInstance {
  return { id, label, kind: "notes" };
}

export function makePulls(id: string, label = "Pull requests"): TerminalInstance {
  return { id, label, kind: "pulls" };
}

// The changes of one pull request, read without checking it out.
export function makePull(id: string, { number, title, url }: PullTabSeed): TerminalInstance {
  return { id, label: `#${number} changes`, kind: "pull", pull: { number, title, url } };
}

// The tab of an action's app, which finds its page again by the action's name.
export function makeApp(id: string, seed: AppTabSeed): TerminalInstance {
  return {
    id,
    label: seed.label,
    kind: "app",
    actionName: seed.actionName,
    ...(seed.emoji ? { emoji: seed.emoji } : {}),
    ...(seed.color ? { color: seed.color } : {}),
  };
}

// A Files tab is named after its view unless the user named it themselves.
export function filesTabLabel(t: TerminalInstance, changesOnly: boolean): string {
  if (changesOnly && followsAgentTitle(t)) return "Changes";
  return terminalDisplayLabel(t);
}

export function walkPanes(node: PaneNode, fn: (pane: PaneLeaf) => void): void {
  if (node.kind === "leaf") { fn(node); return; }
  walkPanes(node.a, fn);
  walkPanes(node.b, fn);
}

export function collectPanes(node: PaneNode): PaneLeaf[] {
  const out: PaneLeaf[] = [];
  walkPanes(node, (p) => out.push(p));
  return out;
}

export function collectTerminals(node: PaneNode): TerminalInstance[] {
  const out: TerminalInstance[] = [];
  walkPanes(node, (p) => out.push(...p.tabs));
  return out;
}

export function findPane(node: PaneNode, paneId: string): PaneLeaf | null {
  if (node.kind === "leaf") return node.id === paneId ? node : null;
  return findPane(node.a, paneId) ?? findPane(node.b, paneId);
}

export interface TerminalLocation {
  paneId: string;
  tabIdx: number;
}

/**
 * Locate a tab by its terminal id (the PTY id carried by status entries), as
 * the pane that owns it plus its index within that pane — the pair every focus
 * path takes. Null when no pane holds it.
 */
export function findTerminalLocation(node: PaneNode, terminalId: string): TerminalLocation | null {
  if (node.kind === "leaf") {
    const tabIdx = node.tabs.findIndex((t) => t.id === terminalId);
    return tabIdx < 0 ? null : { paneId: node.id, tabIdx };
  }
  return findTerminalLocation(node.a, terminalId) ?? findTerminalLocation(node.b, terminalId);
}

export function firstPaneId(node: PaneNode): string {
  return node.kind === "leaf" ? node.id : firstPaneId(node.a);
}

/** The pane whose header lists the running services. */
export function servicesPaneId(node: PaneNode): string {
  return collectPanes(node).find((p) => p.holdsServices)?.id ?? firstPaneId(node);
}

export function lastPaneId(node: PaneNode): string {
  return node.kind === "leaf" ? node.id : lastPaneId(node.b);
}

/**
 * Navigation path from the tree root to the leaf with `paneId`. Each step
 * is 0 (take `a`) or 1 (take `b`). Returns `[]` when the root itself is the
 * target leaf, or `null` if the pane isn't in the tree. Paths stay valid
 * across restore even though pane ids get regenerated.
 */
export function panePath(node: PaneNode, paneId: string): number[] | null {
  const out: number[] = [];
  return buildPanePath(node, paneId, out) ? (out.reverse(), out) : null;
}

function buildPanePath(node: PaneNode, paneId: string, out: number[]): boolean {
  if (node.kind === "leaf") return node.id === paneId;
  if (buildPanePath(node.a, paneId, out)) { out.push(0); return true; }
  if (buildPanePath(node.b, paneId, out)) { out.push(1); return true; }
  return false;
}

export function paneAtPath(node: PaneNode, path: number[]): PaneLeaf | null {
  let current: PaneNode = node;
  for (const step of path) {
    if (current.kind !== "split") return null;
    const child = step === 0 ? current.a : step === 1 ? current.b : null;
    if (!child) return null;
    current = child;
  }
  return current.kind === "leaf" ? current : null;
}

export function siblingPaneId(node: PaneNode, paneId: string): string | null {
  if (node.kind === "leaf") return null;
  if (node.a.kind === "leaf" && node.a.id === paneId) return firstPaneId(node.b);
  if (node.b.kind === "leaf" && node.b.id === paneId) return lastPaneId(node.a);
  return siblingPaneId(node.a, paneId) ?? siblingPaneId(node.b, paneId);
}

export function mapPane(node: PaneNode, paneId: string, fn: (p: PaneLeaf) => PaneLeaf): PaneNode {
  if (node.kind === "leaf") return node.id === paneId ? fn(node) : node;
  const a = mapPane(node.a, paneId, fn);
  const b = mapPane(node.b, paneId, fn);
  if (a === node.a && b === node.b) return node;
  return { ...node, a, b };
}

export function replacePane(node: PaneNode, paneId: string, replacement: PaneNode): PaneNode {
  if (node.kind === "leaf") return node.id === paneId ? replacement : node;
  const a = replacePane(node.a, paneId, replacement);
  const b = replacePane(node.b, paneId, replacement);
  if (a === node.a && b === node.b) return node;
  return { ...node, a, b };
}

/**
 * Remove a pane from the tree. Returns the new root, or null if the removed
 * pane was the only one. When removing one side of a split, the sibling
 * takes the split's place (the split node is collapsed). The panes left of an
 * even row or column stay even.
 */
export function removePane(node: PaneNode, paneId: string): PaneNode | null {
  const next = dropPane(node, paneId);
  const path = panePath(node, paneId);
  const parent = path?.length ? nodeAt(node, path.slice(0, -1)) : null;
  if (!next || parent?.kind !== "split") return next;
  const run = evenRunAround(node, path, parent.direction);
  return run ? evenRunAt(next, run, parent.direction) : next;
}

function dropPane(node: PaneNode, paneId: string): PaneNode | null {
  if (node.kind === "leaf") return node.id === paneId ? null : node;
  if (node.a.kind === "leaf" && node.a.id === paneId) return node.b;
  if (node.b.kind === "leaf" && node.b.id === paneId) return node.a;
  const a = dropPane(node.a, paneId);
  if (a === null) return node.b;
  const b = dropPane(node.b, paneId);
  if (b === null) return node.a;
  if (a === node.a && b === node.b) return node;
  return { ...node, a, b };
}

export function setRatioAtPath(node: PaneNode, path: number[], ratio: number): PaneNode {
  return mapAt(node, path, (at) => {
    if (at.kind !== "split") return at;
    const clamped = Math.max(0.05, Math.min(0.95, ratio));
    return clamped === at.ratio ? at : { ...at, ratio: clamped };
  });
}

/**
 * Split a pane: the original pane becomes child `a`, a new pane (with the
 * given terminal list) becomes child `b`, or `a` with `before`. Returns the
 * new root tree. A row or column whose dividers were never dragged takes the
 * new pane in evenly; otherwise only the split pane gives up half its space.
 */
export function splitAtPane(
  node: PaneNode,
  paneId: string,
  direction: SplitDirection,
  newPane: PaneLeaf,
  before = false,
): PaneNode {
  const existing = findPane(node, paneId);
  if (!existing) return node;
  const run = evenRunAround(node, panePath(node, paneId), direction);
  const next = replacePane(node, paneId, {
    kind: "split",
    direction,
    ratio: 0.5,
    a: before ? newPane : existing,
    b: before ? existing : newPane,
  });
  return run ? evenRunAt(next, run, direction) : next;
}

/**
 * Single source of truth for "is this tab pinned?". All close paths
 * (× icon, Cmd+W hotkey, closeTerminal guard) consult this helper so
 * they cannot drift apart.
 */
export function isTabPinned(pane: PaneLeaf, idx: number): boolean {
  return pane.tabs[idx]?.pinned === true;
}

// Which tabs around one go with it closing: every other, or those to its right.
export type CloseReach = "others" | "right";

// What closing the tabs around `keptId` takes along. Every unpinned tab sits to
// the right of a pinned one.
export function otherClosableTabs(
  tabs: readonly TerminalInstance[],
  keptId: string,
  reach: CloseReach = "others",
): TerminalInstance[] {
  const at = tabs.findIndex((t) => t.id === keptId);
  const from = reach === "right" && at >= 0 && !tabs[at].pinned ? at : 0;
  return tabs.filter((t, i) => i >= from && t.id !== keptId && t.pinned !== true);
}

// A phone lists the project's terminals, not one pane's, so its "Close Other
// Tabs" reaches every pane; a tab it can't see stays. None when `keptId` is gone.
export function otherTerminals(tree: PaneNode, keptId: string): TerminalInstance[] {
  const tabs = collectTerminals(tree);
  return tabs.some((t) => t.id === keptId) ? otherClosableTabs(tabs, keptId).filter(isTerminalTab) : [];
}

export function clampIdx(idx: number | undefined, length: number): number {
  if (typeof idx !== "number" || length === 0) return 0;
  return Math.max(0, Math.min(idx, length - 1));
}

// A selectable entry in a pane's header strip: either a service log (the
// "All" aggregate is a service named ALL_SERVICES) or a terminal/browser/
// review tab.
export type PaneHeaderItem =
  | { kind: "service"; name: string }
  | { kind: "tab"; idx: number };

// The header entries in the left-to-right order PaneView renders them: the
// pinned tabs, the "All" aggregate (only with more than one service), each
// service, then every other tab.
export function paneHeaderItems(pane: PaneLeaf, serviceNames: string[]): PaneHeaderItem[] {
  const items: PaneHeaderItem[] = [];
  pane.tabs.forEach((t, idx) => t.pinned && items.push({ kind: "tab", idx }));
  if (serviceNames.length > 1) items.push({ kind: "service", name: ALL_SERVICES });
  for (const name of serviceNames) items.push({ kind: "service", name });
  pane.tabs.forEach((t, idx) => t.pinned || items.push({ kind: "tab", idx }));
  return items;
}

// Index of the active header entry within `items`: the active service when it
// is still selectable (services absent from `items` — a stale name, or All
// with a single service — fall through), otherwise the active tab. -1 when
// nothing is selectable.
function activeHeaderIndex(items: PaneHeaderItem[], pane: PaneLeaf): number {
  if (pane.activeServiceName) {
    const i = items.findIndex((it) => it.kind === "service" && it.name === pane.activeServiceName);
    if (i >= 0) return i;
  }
  if (pane.tabs.length === 0) return -1;
  const idx = clampIdx(pane.activeTabIdx, pane.tabs.length);
  return items.findIndex((it) => it.kind === "tab" && it.idx === idx);
}

// The header entry `delta` steps from the active one, wrapping around both
// ends. Null when fewer than two entries are selectable.
export function adjacentPaneHeaderItem(
  pane: PaneLeaf,
  serviceNames: string[],
  delta: number,
): PaneHeaderItem | null {
  const items = paneHeaderItems(pane, serviceNames);
  if (items.length < 2) return null;
  const from = activeHeaderIndex(items, pane);
  const base = from < 0 ? 0 : from;
  return items[(base + delta + items.length) % items.length];
}
