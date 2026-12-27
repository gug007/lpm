import { useState, useRef, useCallback, type RefObject } from "react";
import { getProjectTerminals, saveProjectTerminals } from "../../terminals";
import { type PaneNode, collectTerminals, isTerminalTab, panePath } from "../../paneTree";
import { IS_MIRROR_WINDOW } from "../../mirror";
import { withPinnedFirst } from "../../pinnedTabs";
import { rememberPageTabs } from "../../pageTabs";
import { treeToPersisted } from "./persistedTree";
import { rememberLivePtys } from "./leftoverPtys";

// High-frequency events (divider drags, pane focus clicks) mutate state
// on every tick; batch the resulting disk writes to the trailing edge so
// a burst produces ~1 write.
const DEFERRED_PERSIST_MS = 200;

interface UseTreeCoreProps {
  projectName: string;
  onCountRef: RefObject<((count: number) => void) | undefined>;
}

export function useTreeCore({ projectName, onCountRef }: UseTreeCoreProps) {
  const [tree, setTree] = useState<PaneNode | null>(null);
  const [focusedPaneId, setFocusedPaneId] = useState<string | null>(null);

  const treeRef = useRef(tree);
  treeRef.current = tree;
  const focusedRef = useRef(focusedPaneId);
  focusedRef.current = focusedPaneId;

  const deferredPersistTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Set when a restore found saved tabs but couldn't relaunch any of them (the
  // project root moved, an SSH host is down, the config failed to parse). The
  // tree is empty in that case, and writing it out would drop the saved tabs —
  // and their resume commands — for good, turning a transient failure into
  // permanent loss. Hold the saved panes until a real terminal exists again.
  const holdPanesRef = useRef(false);

  const holdPersistedPanes = useCallback(() => {
    holdPanesRef.current = true;
  }, []);

  const persist = useCallback(
    (next: PaneNode | null) => {
      // A mirror window never owns the persisted tree — the owner (main
      // window) is the single source of truth for terminals.json.
      if (IS_MIRROR_WINDOW) return;
      rememberLivePtys(projectName, next);
      rememberPageTabs(projectName, next);
      if (next && collectTerminals(next).some(isTerminalTab)) holdPanesRef.current = false;
      const focusedId = focusedRef.current;
      // serviceFilterModes is a removed field (filter mode is now a single
      // global setting); strip it so a dead key from an earlier build doesn't
      // round-trip back into terminals.json.
      const { serviceFilterModes: _legacy, ...state } = getProjectTerminals(
        projectName,
      ) as ReturnType<typeof getProjectTerminals> & {
        serviceFilterModes?: unknown;
      };
      // Everything but the tree still persists while the panes are held.
      if (holdPanesRef.current) {
        saveProjectTerminals(projectName, state);
        return;
      }
      saveProjectTerminals(projectName, {
        ...state,
        panes: next ? treeToPersisted(next) : undefined,
        focusedPanePath:
          next && focusedId ? panePath(next, focusedId) ?? undefined : undefined,
        // Drop the legacy terminals[] field on save so the old format
        // doesn't get re-read after a round trip.
        terminals: undefined,
      });
    },
    [projectName],
  );

  const cancelDeferredPersist = useCallback(() => {
    if (deferredPersistTimer.current) {
      clearTimeout(deferredPersistTimer.current);
      deferredPersistTimer.current = null;
    }
  }, []);

  const schedulePersist = useCallback(() => {
    cancelDeferredPersist();
    deferredPersistTimer.current = setTimeout(() => {
      deferredPersistTimer.current = null;
      persist(treeRef.current);
    }, DEFERRED_PERSIST_MS);
  }, [cancelDeferredPersist, persist]);

  const applyTree = useCallback(
    (tree: PaneNode | null, focus?: string | null) => {
      const next = tree && withPinnedFirst(tree);
      cancelDeferredPersist();
      // A tab landing before the next render builds on this; from the tree that
      // render replaces, it would overwrite the tab just added.
      treeRef.current = next;
      setTree(next);
      if (focus !== undefined) {
        setFocusedPaneId(focus);
        // Sync ref so persist sees the new focus without waiting for the
        // next render's ref assignment.
        focusedRef.current = focus;
      }
      persist(next);
      onCountRef.current?.(next ? collectTerminals(next).length : 0);
    },
    [cancelDeferredPersist, persist],
  );

  // Teardown helper for the orchestrator's unmount effect: flush any debounced
  // persist so in-flight ratio changes aren't lost.
  const flushDeferredPersist = useCallback(() => {
    if (deferredPersistTimer.current) {
      clearTimeout(deferredPersistTimer.current);
      deferredPersistTimer.current = null;
      persist(treeRef.current);
    }
  }, [persist]);

  return {
    tree,
    focusedPaneId,
    setTree,
    setFocusedPaneId,
    treeRef,
    focusedRef,
    deferredPersistTimer,
    persist,
    holdPersistedPanes,
    cancelDeferredPersist,
    schedulePersist,
    applyTree,
    flushDeferredPersist,
  };
}
