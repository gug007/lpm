import { createStore, type StoreApi } from "zustand/vanilla";

// The selected row and the keyboard cursor, kept outside the tree's render so
// moving either re-renders the rows it leaves and lands on, not the whole list.
export interface TreeCursorState {
  selectedPath: string | null;
  cursorPath: string | null;
  listFocused: boolean;
  filterFocused: boolean;
  // The rows are a filter's matches.
  filtering: boolean;
  // A typed path takes Enter in the filter box, not the matches.
  pathTyped: boolean;
  // The id of the row that Enter opens, for the filter box to point at.
  enterRowId: string;
  // The line Enter opens a file at, when one was typed after its name; else 0.
  enterLine: number;
  // Uploads that just came in, selected until another row is.
  arrived: ReadonlySet<string>;
  // The folder that files held over the list would go into.
  dropDir: string | null;
}

export const NO_ARRIVALS: ReadonlySet<string> = new Set();

export type TreeCursorStore = StoreApi<TreeCursorState>;

export function createTreeCursorStore(enterRowId: string): TreeCursorStore {
  return createStore<TreeCursorState>(() => ({
    selectedPath: null,
    cursorPath: null,
    listFocused: false,
    filterFocused: false,
    filtering: false,
    pathTyped: false,
    enterRowId,
    enterLine: 0,
    arrived: NO_ARRIVALS,
    dropDir: null,
  }));
}

/** Whether `path` is the match that Enter opens from where the focus is. */
export function opensOnEnter(s: TreeCursorState, path: string): boolean {
  return s.filtering && s.cursorPath === path && (s.listFocused || (s.filterFocused && !s.pathTyped));
}
