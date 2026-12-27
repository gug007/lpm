import { useRef, useCallback, type RefObject } from "react";
import { toast } from "../../notifications/toast";
import {
  StopTerminal,
  ClearPaneStatus,
  HoldPaneStatus,
  ReleasePaneStatus,
} from "../../../bridge/commands";
import { disposeInteractivePaneSession } from "../../components/InteractivePane";
import { forgetComposerDraft } from "../../store/composerDrafts";
import { endComposerRewrite } from "../../store/composerRewrites";
import { forgetFiles, hasUnsavedFiles } from "../../components/files/fileDrafts";
import { showUndoCloseToast } from "../../components/UndoCloseToast";
import {
  UNDO_CLOSE_DURATION_MS,
  UNSAVED_CLOSE_DURATION_MS,
  pendingClosesForProject,
  registerPendingClose,
  takePendingClose,
} from "../../pendingClose";
import {
  appendHistoryEntry,
  getProjectTerminals,
  saveProjectTerminals,
  updateProjectTerminalsCache,
} from "../../terminals";
import {
  type PaneNode,
  type PaneLeaf,
  type TerminalInstance,
  type CloseReach,
  makePaneLeaf,
  isTerminalTab,
  findPane,
  firstPaneId,
  siblingPaneId,
  mapPane,
  removePane,
  isTabPinned,
  otherClosableTabs,
} from "../../paneTree";
import { IS_MIRROR_WINDOW } from "../../mirror";
import { busyTabs } from "../../closeGuard";
import { withoutCloseWhenDone } from "../../closeWhenDone";
import { paneClosedMessage, tabsClosedMessage } from "../../paneCloseSummary";
import { projectStatusEntries } from "../../projectStatusEntries";
import { focusAfter, putTabsBack, takeTabs } from "../../tabTake";
import { holdTabs } from "./heldTabs";
import { nextId, appendTerminal, resolveActiveAfterClose, viewAfterClose } from "./util";
import { onTerminalsClosed } from "../../sendLater/closeout";
import { usePaneClose } from "./usePaneClose";

interface UseTabCloseProps {
  projectName: string;
  treeRef: RefObject<PaneNode | null>;
  focusedRef: RefObject<string | null>;
  applyTree: (next: PaneNode | null, focus?: string | null) => void;
  forward: (kind: string, ...args: unknown[]) => void;
  getPane: (paneId: string) => PaneLeaf | null;
}

export function useTabClose({
  projectName,
  treeRef,
  focusedRef,
  applyTree,
  forward,
  getPane,
}: UseTabCloseProps) {
  // Drop a pane from the tree, moving focus to its visual neighbor (or the
  // first remaining pane when the closed pane was the root).
  const collapsePane = useCallback(
    (current: PaneNode, paneId: string) => {
      const sibling = siblingPaneId(current, paneId);
      const next = removePane(current, paneId);
      applyTree(next, next ? (sibling ?? firstPaneId(next)) : null);
    },
    [applyTree],
  );

  // `flush` writes history to disk right away. Callers that go on to persist the
  // tree in the same turn leave it off and let that write carry the entry; the
  // deferred undo-toast finalize has no such follow-up, so it must flush or the
  // entry only survives in memory until some unrelated tree change.
  const recordClosingTabs = useCallback(
    (tabs: TerminalInstance[], flush = false) => {
      const eligible = tabs.filter(
        (t): t is TerminalInstance & { resumeCmd: string } =>
          Boolean(t.resumeCmd),
      );
      if (eligible.length === 0) return;
      let state = getProjectTerminals(projectName);
      const closedAt = Date.now();
      for (const t of eligible) {
        state = appendHistoryEntry(state, {
          label: t.label,
          sessionTitle: t.sessionTitle,
          sessionTitleId: t.sessionTitleId,
          sessionTitleSource: t.sessionTitleSource,
          startCmd: t.startCmd,
          resumeCmd: t.resumeCmd,
          actionName: t.actionName,
          closedAt,
        });
      }
      if (flush) void saveProjectTerminals(projectName, state);
      else updateProjectTerminalsCache(projectName, state);
    },
    [projectName],
  );

  // Releases back-end resources for a set of closing tabs (stop the process,
  // clear any pane status) and records them in history. Both close paths — one
  // tab, or all-but-one — funnel through here so teardown lives in one place.
  const disposeTabs = useCallback(
    (tabs: TerminalInstance[], stop = true, flush = false) => {
      for (const t of tabs) {
        // A peer-closed terminal is already dead on the backend; skip the stop
        // so no redundant stop_terminal is issued.
        if (stop) StopTerminal(t.id).catch(() => {});
        if (isTerminalTab(t)) {
          ClearPaneStatus(projectName, t.id).catch(() => {});
        }
        forgetFiles(t.id);
        endComposerRewrite(t.historyKey ?? t.id);
      }
      recordClosingTabs(tabs, flush);
      onTerminalsClosed(projectName, tabs.map((t) => t.historyKey));
    },
    [recordClosingTabs, projectName],
  );

  // The teardown a held close put off, once nothing can bring the tabs back.
  const endTabs = useCallback(
    (tabs: TerminalInstance[], ...toastIds: string[]) => {
      disposeTabs(tabs, true, true);
      for (const t of tabs) {
        disposeInteractivePaneSession(t.id);
        forgetComposerDraft(t.id, t.historyKey);
      }
      for (const id of toastIds) toast.dismiss(id);
    },
    [disposeTabs],
  );

  // Runs the deferred teardown once the undo window closes (toast auto-closed,
  // dismissed, or the project view unmounts). Idempotent: `takePendingClose`
  // claims the entry so a second trigger — sonner can fire onDismiss right after
  // an unmount-driven finalize — is a no-op.
  const finalizePendingClose = useCallback(
    (id: string) => {
      const entry = takePendingClose(id);
      if (!entry || entry.finalized) return;
      entry.finalized = true;
      endTabs([entry.tab], entry.toastId);
    },
    [endTabs],
  );

  // Restores a pending-close tab into the tree. The PTY and xterm buffer were
  // never torn down, so re-inserting the same tab object reattaches the live
  // session by id and scrollback survives. Prefers the original pane+index; if
  // that pane collapsed while the toast was up, falls back to the focused (or
  // first) leaf, and recreates a root pane if the whole tree is gone.
  const undoPendingClose = useCallback(
    (id: string) => {
      const entry = takePendingClose(id);
      if (!entry || entry.finalized) return;
      entry.finalized = true;
      toast.dismiss(entry.toastId);
      if (isTerminalTab(entry.tab)) ReleasePaneStatus(projectName, id).catch(() => {});
      const current = treeRef.current;
      const pane = current ? findPane(current, entry.paneId) : null;
      if (current && pane) {
        const insertAt = Math.min(entry.tabIdx, pane.tabs.length);
        const next = mapPane(current, entry.paneId, (p) => ({
          ...p,
          tabs: [
            ...p.tabs.slice(0, insertAt),
            entry.tab,
            ...p.tabs.slice(insertAt),
          ],
          activeTabIdx: insertAt,
          activeServiceName: undefined,
        }));
        applyTree(next, entry.paneId);
        return;
      }
      if (current) {
        const focused = focusedRef.current;
        const target =
          focused && findPane(current, focused)
            ? focused
            : firstPaneId(current);
        applyTree(
          mapPane(current, target, (p) => appendTerminal(p, entry.tab)),
          target,
        );
        return;
      }
      const paneId = nextId("pane");
      applyTree(makePaneLeaf(paneId, [entry.tab], 0), paneId);
    },
    [applyTree, projectName],
  );

  // Register a closing terminal tab for undo and raise its toast instead of
  // tearing it down now. Product-language copy only — no PTY/session wording.
  const beginPendingClose = useCallback(
    (pane: PaneLeaf, tabIdx: number) => {
      const tab = pane.tabs[tabIdx];
      const toastId = `close-tab-${tab.id}`;
      const unsaved = hasUnsavedFiles(tab.id);
      // Read before the hold below takes the agent's status off.
      const message = paneClosedMessage([tab], busyTabs([tab], projectStatusEntries(projectName)).length);
      registerPendingClose({
        tab: withoutCloseWhenDone(tab),
        paneId: pane.id,
        tabIdx,
        projectName,
        toastId,
        finalized: false,
      });
      // Its agent runs on until the close is final; a tab that is gone neither
      // shows it nor announces it.
      if (isTerminalTab(tab)) HoldPaneStatus(projectName, tab.id).catch(() => {});
      showUndoCloseToast({
        toastId,
        title: unsaved ? `${message.title} with unsaved changes` : message.title,
        detail: message.detail,
        durationMs: unsaved ? UNSAVED_CLOSE_DURATION_MS : UNDO_CLOSE_DURATION_MS,
        endsHidden: !unsaved,
        onUndo: () => undoPendingClose(tab.id),
        onFinalize: () => finalizePendingClose(tab.id),
      });
    },
    [projectName, undoPendingClose, finalizePendingClose],
  );

  const closeTerminal = useCallback(
    (
      paneId: string,
      tabIdx: number,
      opts?: { stop?: boolean; force?: boolean },
    ) => {
      // Forward by tab id, not index: the mirror's local tree lags the owner's
      // echoed broadcast, so a second close click within that window would carry
      // a stale index and the owner would close whatever tab now sits there —
      // potentially killing a live session's PTY. The owner resolves the id
      // against its authoritative tree (or no-ops if already gone).
      const current = treeRef.current;
      if (!current) return;
      if (IS_MIRROR_WINDOW) {
        const id = findPane(current, paneId)?.tabs[tabIdx]?.id;
        if (id) forward("closeTerminalById", paneId, id, ...(opts?.force ? [true] : []));
        return;
      }
      const pane = findPane(current, paneId);
      if (!pane || !pane.tabs[tabIdx]) return;
      // `force` (a peer-close removing a dead tab, or "Unpin and close", whose
      // Undo brings the tab back pinned) bypasses the pin guard.
      if (!opts?.force && isTabPinned(pane, tabIdx)) return;
      const tab = pane.tabs[tabIdx];
      // Real terminal tabs closed through the normal path defer teardown behind
      // an undo toast; a peer-driven close (stop === false, PTY already dead)
      // and non-PTY tabs (browser/review) tear down immediately. A Files tab
      // holding unsaved edits gets the same undo, so they can be brought back.
      if ((opts?.stop ?? true) && (isTerminalTab(tab) || hasUnsavedFiles(tab.id))) {
        beginPendingClose(pane, tabIdx);
      } else {
        disposeTabs([tab], opts?.stop ?? true);
      }

      // Collapse the pane only when it would otherwise be empty — panes
      // that hold a persistent service tab stay alive even with no
      // interactive terminals.
      if (pane.tabs.length === 1 && !pane.activeServiceName) {
        collapsePane(current, paneId);
        return;
      }

      const newTabs = pane.tabs.filter((_, i) => i !== tabIdx);
      const newActive = resolveActiveAfterClose(
        pane.activeTabIdx,
        tabIdx,
        newTabs.length,
      );
      const next = mapPane(current, paneId, (p) => ({
        ...p,
        tabs: newTabs,
        activeTabIdx: newActive,
      }));
      applyTree(next);
    },
    [applyTree, collapsePane, disposeTabs, beginPendingClose, forward],
  );

  // Closes every unpinned tab in the pane except the one at `tabIdx`, or only
  // those to its right; pinned tabs and the selected tab always survive, so the
  // pane never empties and needs no collapse. The kept tab becomes active unless
  // the one in view stays, and the closed ones wait behind one undo toast.
  const closeOtherTerminals = useCallback(
    (paneId: string, tabIdx: number, reach: CloseReach = "others") => {
      // Forward by the kept tab's id (see closeTerminal) so a stale index can't
      // make the owner keep the wrong tab and close everything else.
      const current = treeRef.current;
      if (!current) return;
      if (IS_MIRROR_WINDOW) {
        const id = findPane(current, paneId)?.tabs[tabIdx]?.id;
        if (id) forward("closeOthersById", paneId, id, reach);
        return;
      }
      const pane = findPane(current, paneId);
      const keptTab = pane?.tabs[tabIdx];
      if (!pane || !keptTab) return;
      const closing = otherClosableTabs(pane.tabs, keptTab.id, reach);
      if (closing.length === 0) return;

      // Read before the hold takes the agents' statuses off.
      const message = tabsClosedMessage(closing, busyTabs(closing, projectStatusEntries(projectName)).length);
      const unsaved = closing.some((t) => hasUnsavedFiles(t.id));
      const { next, taken } = takeTabs(current, new Set(closing.map((t) => t.id)));
      if (!next) return;
      holdTabs({
        projectName,
        taken,
        toastId: `close-${reach}-${keptTab.id}`,
        title: unsaved ? `${message.title} with unsaved changes` : message.title,
        detail: message.detail,
        durationMs: unsaved ? UNSAVED_CLOSE_DURATION_MS : UNDO_CLOSE_DURATION_MS,
        endsHidden: !unsaved,
        onUndo: () => {
          const tree = putTabsBack(treeRef.current, taken);
          applyTree(tree, focusAfter(tree, focusedRef.current));
        },
        onEnd: endTabs,
      });
      applyTree(mapPane(next, paneId, (p) => viewAfterClose(p, pane, keptTab.id, reach)));
    },
    [applyTree, endTabs, forward, projectName],
  );

  // Closes the listed tabs at once, wherever they sit, collapsing any pane left
  // with nothing in it, with no undo toast.
  const closeTerminalsById = useCallback(
    (ids: string[]) => {
      const current = treeRef.current;
      if (!current || IS_MIRROR_WINDOW) return;
      const { next, taken } = takeTabs(current, new Set(ids));
      if (taken.length === 0) return;
      disposeTabs(taken.flatMap((part) => part.tabs.map((t) => t.tab)));
      applyTree(next, focusAfter(next, focusedRef.current));
    },
    [applyTree, disposeTabs],
  );

  const { closePane, finalizePendingPaneClosesForProject } = usePaneClose({
    projectName,
    treeRef,
    applyTree,
    forward,
    collapsePane,
    endTabs,
  });

  // Owner-side resolvers for the mirror's id-addressed close actions: map the
  // terminal id back to its current index in the authoritative tree, then run
  // the normal close. A no-longer-present id is a safe no-op (the tab already
  // closed), which is exactly the double-click case index-based close got wrong.
  const closeTerminalById = useCallback(
    (paneId: string, termId: string, force?: boolean) => {
      const idx = getPane(paneId)?.tabs.findIndex((t) => t.id === termId) ?? -1;
      if (idx >= 0) closeTerminal(paneId, idx, { force });
    },
    [getPane, closeTerminal],
  );
  const closeOthersById = useCallback(
    (paneId: string, termId: string, reach?: CloseReach) => {
      const idx = getPane(paneId)?.tabs.findIndex((t) => t.id === termId) ?? -1;
      if (idx >= 0) closeOtherTerminals(paneId, idx, reach);
    },
    [getPane, closeOtherTerminals],
  );

  // Teardown helper for the orchestrator's unmount effect: pending-close tabs
  // aren't in the tree, so the unmount's stop loop won't stop their PTYs —
  // finalize them now so nothing orphans on unmount/quit. Whole panes go first,
  // and the rest together, so history is written once rather than for each tab.
  const endTabsRef = useRef(endTabs);
  endTabsRef.current = endTabs;
  const finalizePendingClosesForProject = useCallback(() => {
    finalizePendingPaneClosesForProject();
    const held = pendingClosesForProject(projectName).flatMap((e) => takePendingClose(e.tab.id) ?? []);
    if (held.length > 0) endTabsRef.current(held.map((e) => e.tab), ...new Set(held.map((e) => e.toastId)));
  }, [projectName, finalizePendingPaneClosesForProject]);

  return {
    closeTerminal,
    closeOtherTerminals,
    closePane,
    closeTerminalById,
    closeOthersById,
    closeTerminalsById,
    endTabs,
    finalizePendingClosesForProject,
  };
}
