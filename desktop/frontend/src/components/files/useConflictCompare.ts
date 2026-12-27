import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { lineDiffStats } from "../../configReview";
import type { FileConflict } from "./useFileBuffer";

// Whether the editor shows the text on disk beside `mine`, the unsaved one, and
// how many lines tell them apart. Every conflict starts in the editor.
export function useConflictCompare(conflict: FileConflict | null, mine: string) {
  const [on, setOn] = useState(false);
  const theirs = conflict?.theirs ?? null;
  const settled = useDeferredValue(mine);
  const differing = useMemo(() => {
    if (theirs === null) return 0;
    const { added, removed } = lineDiffStats(theirs, settled);
    return Math.max(added, removed);
  }, [theirs, settled]);
  const path = conflict?.path;
  useEffect(() => setOn(false), [path]);
  return { on: on && theirs !== null, theirs: theirs ?? "", differing, onToggle: () => setOn((v) => !v) };
}
