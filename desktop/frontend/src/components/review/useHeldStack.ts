import { useCallback, useEffect, useRef, type RefObject } from "react";
import { heldStack, holdStack, type DirtyBuffer } from "../files/fileDrafts";
import type { DiffRowsStore, DiffRowState } from "./diffPoolRows";
import { syncModelText } from "./modelText";
import type { DiffModels } from "./reviewSource";
import type { RowsAnchor } from "./rowsAnchor";

// Where a remounted stack opens: the row it was reading, as far into it.
export function heldRowsAnchor(holdKey: string | undefined): RowsAnchor | null {
  const anchor = holdKey ? heldStack(holdKey).anchor : null;
  return anchor ? { paths: [anchor.path], index: 0, offset: anchor.offset } : null;
}

interface DraftEntry {
  models: DiffModels | null;
  diskBaseline: string;
}

// Keeps a stack's unsaved edits and reading position with its tab, so a remount
// (the pane split, the tab moved, or brought back by Undo after a close) opens
// where it was with every edit in place. Without a key nothing is held.
export function useHeldStack(
  holdKey: string | undefined,
  entriesRef: RefObject<Map<string, DraftEntry>>,
  rowStore: DiffRowsStore,
  patchRow: (path: string, patch: Partial<DiffRowState>) => void,
) {
  const keyRef = useRef(holdKey);
  keyRef.current = holdKey;
  // Drafts held from before the remount whose file has no entry yet.
  const pendingRef = useRef(new Map<string, DirtyBuffer>());
  const anchorRef = useRef<{ path: string; offset: number } | null>(null);

  // On pool mount: the held drafts wait for their entries, their rows dirty.
  const take = useCallback(
    (listed: (path: string) => boolean) => {
      const key = keyRef.current;
      if (!key) return;
      const { drafts } = heldStack(key);
      pendingRef.current = new Map(drafts);
      for (const path of drafts.keys()) if (listed(path)) patchRow(path, { dirty: true });
      holdStack(key, { drafts: new Map(), dirty: rowStore.getState().dirtyPaths });
    },
    [rowStore, patchRow],
  );

  // On pool teardown, while the models still hold the edits.
  const keep = useCallback(() => {
    const key = keyRef.current;
    if (!key) return;
    const drafts = new Map(pendingRef.current);
    for (const path of rowStore.getState().dirtyPaths) {
      const models = entriesRef.current?.get(path)?.models;
      if (!models) continue;
      drafts.set(path, {
        baseline: entriesRef.current?.get(path)?.diskBaseline ?? "",
        draft: models.modified.getValue(),
      });
    }
    pendingRef.current = new Map();
    holdStack(key, { drafts, dirty: new Set(drafts.keys()) });
  }, [entriesRef, rowStore]);

  // A file's entry was just built from disk: put its held draft back, and raise
  // the conflict if the disk moved on since the draft was made.
  const restore = useCallback(
    (path: string, entry: DraftEntry) => {
      const held = pendingRef.current.get(path);
      if (!held || !entry.models) return;
      pendingRef.current.delete(path);
      const disk = entry.diskBaseline;
      if (held.draft === disk) {
        patchRow(path, { dirty: false });
        return;
      }
      syncModelText(entry.models.modified, held.draft);
      entry.diskBaseline = held.baseline;
      patchRow(path, disk === held.baseline ? { dirty: true } : { dirty: true, theirs: disk });
    },
    [patchRow],
  );

  const holdAnchor = useCallback((path: string, offset: number) => {
    const key = keyRef.current;
    const last = anchorRef.current;
    if (!key || (last && last.path === path && last.offset === offset)) return;
    anchorRef.current = { path, offset };
    holdStack(key, { anchor: anchorRef.current });
  }, []);

  useEffect(() => {
    if (!holdKey) return;
    return rowStore.subscribe((s, prev) => {
      if (s.dirtyPaths !== prev.dirtyPaths) holdStack(holdKey, { dirty: s.dirtyPaths });
    });
  }, [holdKey, rowStore]);

  return { take, keep, restore, holdAnchor };
}
