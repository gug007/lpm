import { useEffect, useRef } from "react";
import type { IndexEntry } from "./filesFilter";
import type { TreeCursorStore } from "./treeCursor";
import type { TreeRow } from "./treeModel";

interface FilterCursorOptions {
  cursorStore: TreeCursorStore;
  // Whether `items` are the matches of `query`.
  filtering: boolean;
  // A row's name is being typed, and Enter is for that.
  naming: boolean;
  query: string;
  results: IndexEntry[] | null;
  items: TreeRow[];
  // Enter in the filter box goes to a typed path instead of the matches.
  pathTyped: boolean;
  // The line typed after the name, 0 without one.
  openLine: number;
  ensureVisible: (index: number) => boolean;
}

// While a filter is typed the cursor sits on the best-ranked match, which the
// tree lists under its folder: the row Enter opens is marked and in view. The
// arrow keys take it from there, until the next thing typed.
export function useFilterCursor({
  cursorStore,
  filtering,
  naming,
  query,
  results,
  items,
  pathTyped,
  openLine,
  ensureVisible,
}: FilterCursorOptions) {
  useEffect(() => {
    cursorStore.setState({ filtering: filtering && !naming, pathTyped, enterLine: openLine });
  }, [cursorStore, filtering, naming, pathTyped, openLine]);

  const placedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!filtering) {
      if (placedFor.current === null) return;
      placedFor.current = null;
      cursorStore.setState((s) => ({ cursorPath: s.selectedPath }));
      return;
    }
    if (!results) return;
    const { cursorPath } = cursorStore.getState();
    if (placedFor.current === query && items.some((it) => it.path === cursorPath)) return;
    placedFor.current = query;
    const best = results[0]?.path ?? null;
    cursorStore.setState({ cursorPath: best });
    ensureVisible(items.findIndex((it) => it.path === best));
  }, [cursorStore, filtering, query, results, items, ensureVisible]);
}
