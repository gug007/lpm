import { useCallback, useEffect, useMemo, useState } from "react";
import { changedUnder, selectionChecks } from "./commitChecks";
import type { Item } from "./treeModel";
import type { ChangedFile } from "./useChangedFiles";

// The Files tab opened as the commit dialog's review rather than as a tab: the
// rail stays on the changes and every row carries the commit checkbox.
export interface CommitReview {
  selected: Set<string>;
  /** The selected files that go in with only some of their changes. */
  partial: ReadonlySet<string>;
  onSetSelection: (paths: string[], select: boolean) => void;
  onClose: () => void;
  // The dialog's layer, for the confirmations the pane raises over it.
  dialogZIndexClassName: string;
}

const NO_PATHS: ReadonlySet<string> = new Set();

// What the pane needs for a review: the rail's checkboxes (a file toggles
// itself, a folder every changed file beneath it), and the unsaved edits of the
// open file and the diff stack together, which the rail marks and a dialog
// reports up.
export function useCommitReview(
  files: readonly ChangedFile[],
  bufferDirty: ReadonlySet<string>,
  review: CommitReview | undefined,
  onDirtyChange: ((count: number) => void) | undefined,
) {
  const [stackDirty, setStackDirty] = useState<ReadonlySet<string>>(NO_PATHS);
  const dirtyPaths = useMemo(
    () => (stackDirty.size ? new Set([...bufferDirty, ...stackDirty]) : bufferDirty),
    [bufferDirty, stackDirty],
  );
  useEffect(() => {
    onDirtyChange?.(dirtyPaths.size);
  }, [onDirtyChange, dirtyPaths]);

  const paths = useMemo(() => files.map((f) => f.path), [files]);
  const selected = review?.selected;
  const partial = review?.partial;
  const onSetSelection = review?.onSetSelection;
  const checks = useMemo(
    () => (selected ? selectionChecks(paths, selected, partial) : undefined),
    [paths, selected, partial],
  );
  const onCheck = useCallback(
    (item: Item, select: boolean) =>
      onSetSelection?.(item.isDir ? changedUnder(paths, item.path) : [item.path], select),
    [paths, onSetSelection],
  );

  return {
    dirtyPaths,
    stackDirty,
    onStackDirty: setStackDirty,
    checks,
    onCheck: onSetSelection ? onCheck : undefined,
  };
}
