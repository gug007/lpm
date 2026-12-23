import { useCallback, useEffect, useMemo, useState } from "react";
import { heldStack, holdStack } from "./fileDrafts";
import { indexEntry, type IndexEntry } from "./filesFilter";
import { decorate } from "./gitDecorations";
import { reviewStack } from "./reviewStack";
import type { ReviewScope } from "./ReviewScopeSwitch";
import { useBranchChanges } from "./useBranchChanges";
import { useChangedFiles, type ChangedFile, type Changes } from "./useChangedFiles";
import { useDiffLayout } from "./useDiffLayout";
import { useDiffView } from "./useDiffView";
import { useFileDiscard } from "./useFileDiscard";
import { useLastTurn } from "./useLastTurn";
import { useViewedFiles } from "./useViewedFiles";

const CHANGES_ONLY_KEY = "lpm:filesChangesOnly";
const NO_DECORATIONS: ReadonlyMap<string, string> = new Map();
const NO_FILES: ChangedFile[] = [];

// The git side of the Files tab: what changed, how the tree marks it, and
// which git view the editor shows — the open file against HEAD, or every
// change as one stack of diffs. `review` holds the rail on the changes and
// opens on the stack, for the commit dialog's review. The Last turn and Branch
// scopes list what the agent's last turn or the branch's own commits changed
// instead, as a read-only stack. With a `holdKey` (the tab), the stack showing
// outlives a remount of the tab.
export function useChangesView(
  root: string,
  selectedPath: string | null,
  active: boolean,
  review = false,
  holdKey?: string,
) {
  const changes = useChangedFiles(root, active);
  const files = changes.status === "ready" ? changes.files : NO_FILES;
  const [changesOnly, setChangesOnly] = useState(
    () => review || localStorage.getItem(CHANGES_ONLY_KEY) === "1",
  );
  const [scope, setScope] = useState<ReviewScope>("uncommitted");
  const scoped = changesOnly && !review;
  const branch = useBranchChanges(root, active && scoped);
  const turn = useLastTurn(root, active && scoped, scope === "turn");
  const readOnlyScope = scope !== "uncommitted" && scoped;
  const stack = useMemo(
    () => (readOnlyScope ? reviewStack(scope, branch, turn) : null),
    [readOnlyScope, scope, branch, turn],
  );
  const stackFiles = stack?.files ?? NO_FILES;
  const railFiles = readOnlyScope ? stackFiles : files;
  const workingDecorations = useMemo(
    () => (changes.status === "ready" ? decorate(changes.files) : NO_DECORATIONS),
    [changes],
  );
  const stackDecorations = useMemo(() => decorate(stackFiles), [stackFiles]);
  const decorations = readOnlyScope ? stackDecorations : workingDecorations;
  const workingTicks = useViewedFiles(root, files, active && scoped && !readOnlyScope);
  const stackTicks = useViewedFiles(root, stackFiles, active && readOnlyScope, "base", stack?.base, stack?.head);
  const [allWanted, setAllWanted] = useState(
    () => review || (!!holdKey && heldStack(holdKey).shown),
  );
  useEffect(() => {
    if (holdKey) holdStack(holdKey, { shown: allWanted });
  }, [holdKey, allWanted]);
  const layout = useDiffLayout();
  // The open file's diff is always against HEAD, so its own changes decide.
  const status = selectedPath ? workingDecorations.get(selectedPath) : undefined;
  const diff = useDiffView(root, selectedPath, status, active);
  const discard = useFileDiscard(root, changes);
  // The filter ranks the changed files rather than the project index while the
  // rail is on the git view.
  const items = useMemo<IndexEntry[] | null>(
    () => (changesOnly ? railFiles.map((f) => indexEntry(f.path, false)) : null),
    [changesOnly, railFiles],
  );

  const stackChanges = useMemo<Changes>(() => {
    const from = scope === "turn" ? turn : branch;
    return from.status === "ready" ? { status: "ready", files: stackFiles } : from;
  }, [scope, turn, branch, stackFiles]);

  const allChanges = allWanted && changesOnly && files.length > 0;
  // Once shown, the stack stays mounted behind an opened file, so its unsaved
  // edits and scroll position are there on the way back.
  const [stackShown, setStackShown] = useState(false);
  useEffect(() => {
    if (allChanges) setStackShown(true);
  }, [allChanges]);

  const showChangesOnly = useCallback((on: boolean) => {
    localStorage.setItem(CHANGES_ONLY_KEY, on ? "1" : "0");
    setChangesOnly(on);
    if (!on) {
      setAllWanted(false);
      setStackShown(false);
      if (holdKey) holdStack(holdKey, { anchor: null });
    }
  }, [holdKey]);

  return {
    changes,
    files,
    scope,
    showScope: setScope,
    branch,
    turn,
    readOnlyScope,
    stack,
    // What the rail lists: the uncommitted files, or the read-only scope's.
    railChanges: readOnlyScope ? stackChanges : changes,
    // The files ticked off there, in the uncommitted ones even behind them.
    ticks: readOnlyScope ? stackTicks : workingTicks,
    workingTicks,
    decorations,
    status,
    diff,
    discard,
    items,
    changesOnly,
    showChangesOnly,
    // The stack exists only where there is something to stack; the last change
    // committed away hands the editor back to the open file.
    allChanges,
    stackMounted: allChanges || (stackShown && changesOnly && files.length > 0),
    showAllChanges: setAllWanted,
    ...layout,
  };
}
