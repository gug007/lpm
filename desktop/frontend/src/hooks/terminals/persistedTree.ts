import {
  AdoptTerminal,
  StartTerminal,
  StartTerminalForRestore,
  StartTerminalWithCwdEnv,
  TerminalExists,
} from "../../../bridge/commands";
import { askHostFollows } from "../../peer/hostFollows";
import { isPeerMarked } from "../../peer/markers";
import { accountSessionId } from "../../agentSession";
import {
  type PersistedPaneNode,
  type PersistedTab,
  type PersistedTerminalEntry,
} from "../../terminals";
import {
  type PaneNode,
  type TerminalInstance,
  collectTerminals,
  followsAgentTitle,
  makePaneLeaf,
  makeTerminal,
  clampIdx,
  terminalDisplayLabel,
  isTerminalTab,
} from "../../paneTree";
import { uniqueSessionTitle } from "../../terminalLabels";
import { nextId } from "./util";

/**
 * Walks a persisted tree and launches a fresh PTY for each terminal in
 * every leaf pane. Tabs within a pane are started in parallel; split
 * subtrees (`a` and `b`) are also reified in parallel.
 *
 * Tolerant of partial failure: a tab whose PTY won't start is dropped into
 * `dropped` and the rest of the tree still comes back, and a split whose side
 * came back empty collapses to its sibling. Losing every tab because one
 * action was renamed or one SSH host is unreachable would strand whole
 * sessions. Returns null only when nothing at all could be restored; the
 * caller stops the PTYs launched so far via `startedIds`.
 *
 * `discarded` is the other, non-failure exit: a peer tab whose terminal is gone
 * and which the host brings back itself has nothing to relaunch here, so it
 * leaves the tree without counting as a loss and the caller is free to erase it
 * from disk.
 *
 * `replacedIds` names the new ptys started for peer tabs whose terminal the host
 * no longer had — tabs that come back as something other than what they were,
 * which the caller tells the user about.
 *
 * `onReady` hears of each tab as soon as its terminal is there, ahead of the
 * slowest one the tree waits for.
 */
export async function reifyTreeWithFreshPtys(
  node: PersistedPaneNode,
  projectName: string,
  startedIds: string[],
  dropped: PersistedTab[] = [],
  discarded: PersistedTab[] = [],
  replacedIds: string[] = [],
  keptIds: string[] = [],
  onReady?: (tab: PersistedTab) => void,
): Promise<PaneNode | null> {
  const restored = await reifyTree(node, projectName, startedIds, dropped, discarded, replacedIds, keptIds, onReady);
  return restored ? disambiguateRestoredSessionTitles(restored) : null;
}

// How long a restore waits for the peer connection before deciding what to do
// with a terminal it can't ask about. Restore routinely beats the connection by a
// second or two on a cold start, and the tabs are checked in parallel, so this is
// one short wait for the whole tree rather than one per tab.
const PEER_CHECK_WINDOW_MS = 8000;
const PEER_CHECK_RETRY_MS = 500;

/**
 * Whether to adopt a persisted peer terminal rather than launch a new one.
 *
 * Three outcomes, and the third is the one that bites. `true` — the host still
 * has it. `false` — the host genuinely lost it, so a fresh pty is right. But
 * "couldn't ask" is neither: launching a terminal we failed to verify leaves the
 * real one running on the host with nothing attached to it — a stranded agent
 * burning tokens, plus a duplicate nobody can reconcile.
 *
 * So retry across a short window first, which covers the ordinary cold start
 * where restore simply got there before the peer connected. If it still can't be
 * asked, adopt on faith: the host keeps its terminals across our restart by
 * design, so the id is far more likely live than not, and the attach re-subscribes
 * by itself once the peer connects. Being wrong costs a blank pane the user can
 * close; the other way costs a running agent.
 */
async function shouldAdoptPeerTerminal(id: string): Promise<boolean> {
  const deadline = Date.now() + PEER_CHECK_WINDOW_MS;
  for (;;) {
    try {
      return await TerminalExists(id);
    } catch {
      if (Date.now() >= deadline) return true;
      await new Promise((resolve) => setTimeout(resolve, PEER_CHECK_RETRY_MS));
    }
  }
}

interface ReifiedTab {
  id: string;
  adopted: boolean;
  /** Our own terminal, which the terminal host kept running. */
  kept?: boolean;
  replacedPeer?: boolean;
}

/**
 * The pty backing a restored tab: an existing one when the tab wraps a pty
 * someone else owns, a freshly started one otherwise, and null when the tab has
 * nothing left to back it and should go away.
 *
 * Only the machine that started a terminal relaunches it. A peer terminal the
 * host opened (`fromHost`) is the host's to bring back after it restarts — it
 * relaunches its own tabs, and the next sync opens them here — so a second launch
 * from this side would run the same session twice. A host that follows (see
 * hostFollows) brings back the tabs this Mac opened there too, under the names
 * and in the places it gave them, so those are left to it as well.
 *
 * Our own terminal may still be running too: the terminal host keeps them while
 * lpm is closed or restarting (`keptId`). Taken back, the pane replays what it
 * missed; gone, the tab starts afresh like any other.
 *
 * Two kinds of tab persist an id because their pty isn't ours:
 *
 *   - a PEER terminal (client side, marked id): it belongs to the other machine,
 *     which kept it running along with its scrollback ring. Relaunching would
 *     strand the live session and any agent inside it and hand back an empty
 *     pane; adopting lets the normal attach path replay the host's scrollback.
 *   - a peer-opened tab (host side, unmarked local id): a peer spawned this pty
 *     here. Ours to ask about directly — one local call, no waiting on a peer
 *     link. Still running, it is adopted. Gone, it comes back like a tab of ours
 *     when the peer left that to us (`restoreHere`); otherwise the peer
 *     relaunches it, and a shell here as well would be a zombie — the
 *     amplifier that once turned 6 tabs into 81.
 */
async function reifyTab(t: PersistedTab, projectName: string): Promise<ReifiedTab | null> {
  if (t.keptId && (await AdoptTerminal(t.keptId).catch(() => false))) {
    return { id: t.keptId, adopted: true, kept: true };
  }
  if (t.id) {
    if (isPeerMarked(t.id)) {
      if (await shouldAdoptPeerTerminal(t.id)) return { id: t.id, adopted: true };
      if (t.fromHost || (await askHostFollows(projectName))) return null;
      return { id: await startFresh(t, projectName), adopted: false, replacedPeer: true };
    }
    if (await TerminalExists(t.id).catch(() => false)) return { id: t.id, adopted: true };
    if (!t.restoreHere) return null;
  }
  return { id: await startFresh(t, projectName), adopted: false };
}

// A tab that continues a conversation restarts on the account holding it,
// whatever account new sessions in the project use now. One whose agent was
// quit continues nothing.
function startFresh(t: PersistedTab, projectName: string): Promise<string> {
  return startTabTerminal(projectName, t, t.agentEnded ? undefined : accountSessionId(t.resumeCmd));
}

// Its agent never named a conversation to bring back, as Gemini doesn't, so the
// tab reopens as a plain shell.
function leftToItsShell(t: PersistedTab): boolean {
  return t.agentReports === true && !(t.resumeCmd ?? t.startCmd);
}

// A tab's pty as the tab last ran: in the folder it moved with, else as its
// action, else as a plain terminal in its shell.
export function startTabTerminal(
  projectName: string,
  tab: Pick<PersistedTab, "cwd" | "actionName" | "shell">,
  sessionId: string | undefined,
): Promise<string> {
  if (tab.cwd) {
    const shell = tab.actionName ? undefined : tab.shell;
    return StartTerminalWithCwdEnv(projectName, tab.cwd, {}, sessionId, undefined, undefined, undefined, undefined, shell);
  }
  return tab.actionName
    ? StartTerminalForRestore(projectName, tab.actionName, sessionId)
    : StartTerminal(projectName, sessionId, undefined, undefined, undefined, tab.shell);
}

async function reifyTree(
  node: PersistedPaneNode,
  projectName: string,
  startedIds: string[],
  dropped: PersistedTab[],
  discarded: PersistedTab[],
  replacedIds: string[],
  keptIds: string[],
  onReady?: (tab: PersistedTab) => void,
): Promise<PaneNode | null> {
  if (node.kind === "leaf") {
    const persistedTabs = node.tabs ?? [];
    // A service-only pane (no interactive terminals, just an active service
    // tab) is allowed. A truly empty pane is dropped.
    if (persistedTabs.length === 0 && !node.activeServiceName) return null;
    const results = await Promise.allSettled(
      persistedTabs.map(async (t) => {
        if (t.page) return null;
        const tab = await reifyTab(t, projectName);
        if (tab) onReady?.(t);
        return tab;
      }),
    );
    const tabs: TerminalInstance[] = [];
    // Persisted index -> index in the surviving tabs, so the active tab stays
    // selected when an earlier tab dropped out.
    const newIdx: number[] = [];
    results.forEach((result, i) => {
      const t = persistedTabs[i];
      if (t.page) {
        newIdx.push(tabs.length);
        tabs.push(t.page);
        return;
      }
      if (result.status !== "fulfilled") {
        newIdx.push(-1);
        dropped.push(t);
        return;
      }
      if (!result.value) {
        newIdx.push(-1);
        discarded.push(t);
        return;
      }
      const { id, adopted, kept, replacedPeer } = result.value;
      // Only ptys we launched go in `startedIds` — the caller stops those when
      // the restore fails outright, and an adopted terminal is someone's live
      // session (very possibly a running agent), not ours to kill.
      if (!adopted) startedIds.push(id);
      if (kept) keptIds.push(id);
      if (replacedPeer) replacedIds.push(id);
      newIdx.push(tabs.length);
      tabs.push(
        makeTerminal(id, t.label ?? "Terminal", {
          sessionTitle: t.sessionTitle,
          sessionTitleId: t.sessionTitleId,
          sessionTitleSource: t.sessionTitleSource,
          historyKey: t.historyKey,
          memory: t.memory,
          startCmd: t.startCmd,
          resumeCmd: t.resumeCmd,
          agentEnded: t.agentEnded || (!adopted && leftToItsShell(t)),
          agentReports: adopted && t.agentReports,
          agentSession: adopted ? t.agentSession : undefined,
          actionName: t.actionName,
          shell: t.shell,
          cwd: t.cwd,
          pinned: t.pinned,
          emoji: t.emoji,
          color: t.color,
          peerAdopted: adopted && !kept && !isPeerMarked(id),
          fromHost: t.fromHost,
          restoreHere: adopted && !kept && t.restoreHere,
          forkOf: t.forkOf,
        }),
      );
    });
    if (tabs.length === 0 && !node.activeServiceName) return null;
    const savedActive = newIdx[clampIdx(node.activeTabIdx, persistedTabs.length)] ?? -1;
    const activeTabIdx =
      savedActive >= 0 ? savedActive : clampIdx(node.activeTabIdx, tabs.length);
    const pane = makePaneLeaf(nextId("pane"), tabs, activeTabIdx);
    if (node.activeServiceName) pane.activeServiceName = node.activeServiceName;
    if (node.holdsServices) pane.holdsServices = true;
    return pane;
  }
  if (!node.a || !node.b) return null;
  const [a, b] = await Promise.all([
    reifyTree(node.a, projectName, startedIds, dropped, discarded, replacedIds, keptIds, onReady),
    reifyTree(node.b, projectName, startedIds, dropped, discarded, replacedIds, keptIds, onReady),
  ]);
  if (!a || !b) return a ?? b;
  return {
    kind: "split",
    direction: node.direction === "col" ? "col" : "row",
    ratio: typeof node.ratio === "number" ? node.ratio : 0.5,
    a,
    b,
  };
}

// Restored titles are made unique against the labels that can't move — tabs
// with no title of their own, and manually named ones.
function disambiguateRestoredSessionTitles(node: PaneNode): PaneNode {
  const movableTitle = (tab: TerminalInstance): tab is TerminalInstance &
    { sessionTitle: string } => !!tab.sessionTitle && followsAgentTitle(tab);
  const usedLabels = collectTerminals(node)
    .filter((tab) => !movableTitle(tab))
    .map(terminalDisplayLabel);
  const visit = (current: PaneNode): PaneNode => {
    if (current.kind === "split") {
      return { ...current, a: visit(current.a), b: visit(current.b) };
    }
    return {
      ...current,
      tabs: current.tabs.map((tab) => {
        if (!movableTitle(tab)) return tab;
        const title = uniqueSessionTitle(tab, tab.sessionTitle, usedLabels);
        usedLabels.push(terminalDisplayLabel({ ...tab, sessionTitle: title }));
        return title === tab.sessionTitle
          ? tab
          : { ...tab, sessionTitle: title };
      }),
    };
  };
  return visit(node);
}

/**
 * Saves each tab's pty id for restore to take back: our own as `keptId`, since
 * the terminal host may keep it running while lpm is closed, and label/startCmd/
 * resumeCmd so restore can relaunch it when it didn't.
 *
 * A tab whose pty a peer owns is the exception worth keeping: whether the pty
 * lives on the other machine (peer-marked id) or here on behalf of a peer
 * (`peerAdopted`, an unmarked local id), it keeps running while we're closed, so
 * the id is still good when we come back — `reifyTab` re-adopts the live session
 * instead of stranding it, and a close arriving from the peer can still name it.
 */
export function treeToPersisted(node: PaneNode): PersistedPaneNode {
  if (node.kind === "leaf") {
    return {
      kind: "leaf",
      activeTabIdx: node.activeTabIdx,
      ...(node.activeServiceName ? { activeServiceName: node.activeServiceName } : {}),
      ...(node.holdsServices ? { holdsServices: true } : {}),
      // Only terminal tabs persist; non-PTY tabs (browser webviews, files,
      // memory) are ephemeral and don't survive restart, only a reload
      // (pageTabs.ts).
      tabs: node.tabs
        .filter(isTerminalTab)
        .map((t) => ({
          label: t.label,
          ...(isPeerMarked(t.id) || t.peerAdopted ? { id: t.id } : { keptId: t.id }),
          ...(t.agentSession ? { agentSession: t.agentSession } : {}),
          ...(t.fromHost ? { fromHost: true } : {}),
          ...(t.peerAdopted && t.restoreHere ? { restoreHere: true } : {}),
          ...(t.sessionTitle ? { sessionTitle: t.sessionTitle } : {}),
          ...(t.sessionTitleId ? { sessionTitleId: t.sessionTitleId } : {}),
          ...(t.sessionTitleSource ? { sessionTitleSource: t.sessionTitleSource } : {}),
          ...(t.historyKey ? { historyKey: t.historyKey } : {}),
          ...(t.memory ? { memory: t.memory } : {}),
          ...(t.startCmd ? { startCmd: t.startCmd } : {}),
          ...(t.resumeCmd ? { resumeCmd: t.resumeCmd } : {}),
          ...(t.agentEnded ? { agentEnded: true } : {}),
          ...(t.agentReports ? { agentReports: true } : {}),
          ...(t.actionName ? { actionName: t.actionName } : {}),
          ...(t.shell ? { shell: t.shell } : {}),
          ...(t.cwd ? { cwd: t.cwd } : {}),
          ...(t.pinned ? { pinned: true } : {}),
          ...(t.emoji ? { emoji: t.emoji } : {}),
          ...(t.color ? { color: t.color } : {}),
          ...(t.forkOf ? { forkOf: t.forkOf } : {}),
        })),
    };
  }
  return {
    kind: "split",
    direction: node.direction,
    ratio: node.ratio,
    a: treeToPersisted(node.a),
    b: treeToPersisted(node.b),
  };
}

export function legacyEntriesToTree(entries: PersistedTerminalEntry[] | undefined): PersistedPaneNode | null {
  if (!entries || entries.length === 0) return null;
  return {
    kind: "leaf",
    activeTabIdx: 0,
    tabs: entries.map((e) => ({
      label: e.label,
      ...(e.startCmd ? { startCmd: e.startCmd } : {}),
      ...(e.resumeCmd ? { resumeCmd: e.resumeCmd } : {}),
    })),
  };
}
