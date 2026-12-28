import { useEffect, useState, type Dispatch, type SetStateAction, type RefObject } from "react";
import { StopTerminal } from "../../../bridge/commands";
import { interfaceDown } from "../../interfaceDown";
import {
  collectPersistedTabs,
  getProjectTerminals,
  rememberLostSessions,
  updateProjectTerminalsCache,
  type PersistedTab,
} from "../../terminals";
import {
  type PaneNode,
  collectTerminals,
  firstPaneId,
  isTerminalTab,
  paneAtPath,
} from "../../paneTree";
import {
  IS_MIRROR_WINDOW,
  onMirrorClosed,
  onMirrorTree,
  requestMirrorTree,
} from "../../mirror";
import { agentRelaunchCmd } from "../../agentRelaunch";
import { isPeerName } from "../../peer/markers";
import {
  discardRelaunchNotices,
  queueRelaunchNotice,
  relaunchNoticeFor,
} from "../../peer/relaunchNotices";
import { reifyTreeWithFreshPtys } from "./persistedTree";
import { restoringTabsOf, savedTreeOf, withTabReady, type RestoringTabs } from "./restoringTabs";
import { stopLeftoverPtys } from "./leftoverPtys";
import { claimUnclaimedTerminals, keptIdsOf, withTabsFor } from "./keptTerminals";

// StrictMode mounts, cleans up and mounts again before this resolves, so a
// restore that waits for it never takes back the kept terminals the mount that
// stays will take, only to stop them.
const afterRemount = () => Promise.resolve();

interface UseSessionRestoreProps {
  projectName: string;
  treeRef: RefObject<PaneNode | null>;
  focusedRef: RefObject<string | null>;
  onCountRef: RefObject<((count: number) => void) | undefined>;
  restoreSettled: RefObject<Promise<void>>;
  setTree: Dispatch<SetStateAction<PaneNode | null>>;
  setFocusedPaneId: Dispatch<SetStateAction<string | null>>;
  applyTree: (next: PaneNode | null, focus?: string | null) => void;
  persist: (next: PaneNode | null) => void;
  holdPersistedPanes: () => void;
  scheduleCmdInject: (id: string, cmd: string, prompt?: string | string[]) => void;
}

export function useSessionRestore({
  projectName,
  treeRef,
  focusedRef,
  onCountRef,
  restoreSettled,
  setTree,
  setFocusedPaneId,
  applyTree,
  persist,
  holdPersistedPanes,
  scheduleCmdInject,
}: UseSessionRestoreProps): RestoringTabs | null {
  // Read in the first render, so a project with saved tabs never shows as empty.
  const [restoring, setRestoring] = useState(() =>
    restoringTabsOf(savedTreeOf(projectName), getProjectTerminals(projectName).focusedPanePath),
  );

  // Restore saved tree on mount. Each leaf's terminals are taken back from the
  // terminal host when it kept them running, else re-launched with fresh PTY
  // ids; restore commands are re-injected (resumeCmd takes
  // precedence so programs with session resume land back in their
  // previous conversation instead of restarting fresh). Falls back to
  // converting the legacy terminals[] array into a single root pane.
  useEffect(() => {
    // Mirror window: don't reify fresh PTYs. Adopt the owner's LIVE tree (same
    // process-global PTY ids) over the cross-window channel and keep it synced.
    // Re-request until the owner answers so mount ordering doesn't matter.
    if (IS_MIRROR_WINDOW) {
      let gotTree = false;
      const offClosed = onMirrorClosed(projectName, (history) =>
        updateProjectTerminalsCache(projectName, { ...getProjectTerminals(projectName), history }),
      );
      const off = onMirrorTree(projectName, (payload) => {
        gotTree = true;
        setRestoring(null);
        setTree(payload.tree);
        setFocusedPaneId(payload.focusedPaneId);
        onCountRef.current?.(payload.tree ? collectTerminals(payload.tree).length : 0);
      });
      requestMirrorTree(projectName);
      const retry = setInterval(() => {
        if (gotTree) clearInterval(retry);
        else requestMirrorTree(projectName);
      }, 500);
      const stopRetry = setTimeout(() => {
        clearInterval(retry);
        setRestoring(null);
      }, 10000);
      // Self-heal on activation: if this mirror's tree went stale for any
      // reason (owner remounted and lost its armed state, retries expired,
      // a broadcast was missed), re-syncing costs one request+answer.
      const onWinFocus = () => requestMirrorTree(projectName);
      window.addEventListener("focus", onWinFocus);
      return () => {
        off();
        offClosed();
        clearInterval(retry);
        clearTimeout(stopRetry);
        window.removeEventListener("focus", onWinFocus);
      };
    }

    const saved = getProjectTerminals(projectName);
    const persistedTree = savedTreeOf(projectName);
    const savedTabs = collectPersistedTabs(persistedTree ?? undefined);
    setRestoring(restoringTabsOf(persistedTree, saved.focusedPanePath));
    stopLeftoverPtys(projectName, keptIdsOf(persistedTree));
    if (!persistedTree) {
      let gone = false;
      const claimed: string[] = [];
      void afterRemount()
        .then(() => (gone ? [] : claimUnclaimedTerminals(projectName)))
        .then((ids) => {
          claimed.push(...ids);
          if (gone) return claimed.forEach((id) => StopTerminal(id).catch(() => {}));
          if (ids.length === 0) return;
          const tree = withTabsFor(ids, treeRef.current);
          applyTree(tree, focusedRef.current ?? firstPaneId(tree));
          onCountRef.current?.(collectTerminals(tree).length);
        });
      return () => {
        gone = true;
        if (!interfaceDown()) claimed.forEach((id) => StopTerminal(id).catch(() => {}));
      };
    }

    let settle!: () => void;
    restoreSettled.current = new Promise((r) => (settle = r));

    // Pane ids are regenerated on reify, so we look the previously focused
    // pane up by its position in the tree and map it to its new id.
    const savedFocusedPath = saved.focusedPanePath;
    let cancelled = false;
    const allStartedIds: string[] = [];
    // Terminals the host kept that this restore took back: stopped with the
    // project's view, like the ones it started.
    const keptIds: string[] = [];
    const replacedIds: string[] = [];

    (async () => {
      await afterRemount();
      if (cancelled) return;
      const dropped: PersistedTab[] = [];
      const discarded: PersistedTab[] = [];
      const reified = await reifyTreeWithFreshPtys(
        persistedTree,
        projectName,
        allStartedIds,
        dropped,
        discarded,
        replacedIds,
        keptIds,
        (tab) => {
          if (!cancelled) setRestoring((current) => withTabReady(current, savedTabs.indexOf(tab)));
        },
      );
      const unclaimed = cancelled ? [] : await claimUnclaimedTerminals(projectName, reified);
      keptIds.push(...unclaimed);
      const restored = unclaimed.length > 0 ? withTabsFor(unclaimed, reified) : reified;
      if (cancelled || !restored) {
        [...allStartedIds, ...keptIds].forEach((id) => StopTerminal(id).catch(() => {}));
        if (!cancelled) {
          setRestoring(null);
          // Nothing came back. When every tab was a peer tab the host brings back
          // itself, that's a clean outcome, not a failure: write the empty tree so
          // the dead entries stop coming back on every mount. Otherwise hold the
          // saved tabs on disk, so a transient failure (root moved, SSH host
          // down) doesn't erase them for good.
          const cleanlyEmpty = dropped.length === 0 && discarded.length > 0;
          if (cleanlyEmpty) persist(null);
          else holdPersistedPanes();
          // Either way the sessions left the tree, so file them in history to
          // stay reachable from "Resume session".
          void rememberLostSessions(
            projectName,
            cleanlyEmpty ? discarded : collectPersistedTabs(persistedTree),
          );
          onCountRef.current?.(0);
        }
        settle();
        return;
      }
      void rememberLostSessions(projectName, [...dropped, ...discarded]);
      const all = collectTerminals(restored);
      // Queued ahead of the render that mounts these panes, which is where they
      // are taken.
      const replaced = new Set(replacedIds);
      all.forEach((t) => {
        if (replaced.has(t.id)) queueRelaunchNotice(t.id, relaunchNoticeFor(t));
      });
      setRestoring(null);
      setTree(restored);
      // Sync the ref now: a create awaiting `restoreSettled` resumes in a
      // microtask, before the re-render updates treeRef, and must append to
      // the restored tree rather than start a fresh root pane.
      treeRef.current = restored;
      const savedFocusedLeaf = savedFocusedPath
        ? paneAtPath(restored, savedFocusedPath)
        : null;
      const focused = savedFocusedLeaf?.id ?? firstPaneId(restored);
      setFocusedPaneId(focused);
      focusedRef.current = focused;
      // Write the tree we actually ended up with. Restore mints ids but reaches
      // disk through nothing else (persist() runs from applyTree/schedulePersist,
      // and restore uses the raw setters), so without this the saved id stays
      // frozen at the first one ever minted and every later launch asks about a
      // dead pty — starting another terminal beside one still running.
      //
      // Only when nothing failed. Discards are fine to write out — erasing them
      // is the point — but a `dropped` tab still has a live session behind it,
      // and writing the tree without it is the erasure holdPersistedPanes()
      // exists to prevent.
      if (dropped.length === 0) persist(restored);
      else if (!all.some(isTerminalTab)) holdPersistedPanes();
      onCountRef.current?.(all.length);
      // Only into ptys this restore launched. The others were adopted from a
      // peer that kept them running while we were closed, so their program is
      // already up — typing the launch command again would land in a live
      // agent's prompt.
      const launched = new Set(allStartedIds);
      all.forEach((t) => {
        if (!launched.has(t.id)) return;
        // A tab whose agent was quit reopens as the shell it was left as.
        const cmd = t.agentEnded ? undefined : (t.resumeCmd ?? t.startCmd);
        void agentRelaunchCmd(projectName, cmd, t.startCmd).then((run) => {
          if (run && !cancelled) scheduleCmdInject(t.id, run);
        });
      });
      settle();
    })();

    return () => {
      cancelled = true;
      settle();
      // A restore still in flight stops its peer ptys itself when it lands, since
      // they never made it into a tree. One that finished handed them to the tree,
      // and like every peer terminal they run on while this project is off screen.
      if (!interfaceDown()) {
        [...allStartedIds, ...keptIds]
          .filter((id) => !isPeerName(id))
          .forEach((id) => StopTerminal(id).catch(() => {}));
      }
      discardRelaunchNotices(replacedIds);
    };
  }, [projectName, scheduleCmdInject]);

  return restoring;
}
