import type { Terminal } from "@xterm/xterm";
import {
  FIND_RESULT_LIMIT,
  type FindDirection,
  type FindOptions,
  type FindOutcome,
  type FindResults,
  type FindTarget,
  watchFindResults,
} from "./terminalFind";

// One terminal Find looks through: the one a pane shows, or one of the services
// side by side in the All view.
export interface Findable {
  find: (query: string, direction: FindDirection, options: FindOptions) => FindOutcome;
  clearSearch: () => void;
  setFilter: (query: string | null, onCount?: (count: number) => void) => void;
  findTarget: () => FindTarget | null;
}

interface Column {
  // A pane hands out a new handle on every render; its terminal stays.
  pane: Findable;
  term: Terminal;
  search: FindTarget["search"];
  results: FindResults;
  filtered: number;
  stop?: () => void;
}

const NONE: FindResults = { index: -1, count: 0 };

const selectionStart = ({ term }: Column) => term.getSelectionPosition()?.start ?? null;

// Find over all the columns of a pane as if they were one. Every column marks its
// matches; only one at a time holds the current one, and stepping past its last
// goes on to the next column that has any.
export class PaneFinder {
  private columns: Column[] = [];
  private active: Column | null = null;
  private listener: ((results: FindResults) => void) | null = null;
  private last = "";
  private searching = false;
  // What Find itself has selected, which isn't the person's own selection.
  private marked = "";

  constructor(private readonly panes: () => Findable[]) {}

  find(query: string, direction: FindDirection, options: FindOptions): FindOutcome {
    this.refresh();
    const asked = JSON.stringify([query, options]);
    const again = asked === this.last;
    this.last = asked;
    this.searching = true;
    try {
      return again ? this.step(query, direction, options) : this.start(query, direction, options);
    } finally {
      this.searching = false;
      this.report();
    }
  }

  watch(onResults: (results: FindResults) => void): () => void {
    this.listener = onResults;
    this.refresh();
    return () => {
      if (this.listener !== onResults) return;
      this.listener = null;
      this.columns.forEach(unwatch);
    };
  }

  filter(query: string | null, onCount: (count: number) => void): void {
    this.refresh();
    for (const column of this.columns) column.filtered = 0;
    for (const column of this.columns) {
      column.pane.setFilter(query, (count) => {
        column.filtered = count;
        onCount(this.columns.reduce((sum, c) => sum + c.filtered, 0));
      });
    }
  }

  /** What the person has selected in one line of a column, to look for. Empty
   *  for nothing, several lines, or the match Find itself selected. */
  selectedText(): string {
    this.refresh();
    const focused = this.columns.filter((c) => c.term.element?.contains(document.activeElement));
    for (const column of [...focused, ...this.columns]) {
      const selected = column.term.getSelection();
      if (!selected.trim() || selected === this.marked) continue;
      if (/[\r\n]/.test(selected.trim())) return "";
      this.active = column;
      return selected.trim();
    }
    return "";
  }

  clear(): void {
    for (const { pane } of this.columns) {
      pane.clearSearch();
      pane.setFilter(null);
    }
  }

  // Services come and go, and one that restarts gets a new terminal.
  private refresh(): void {
    const known = new Map(this.columns.map((c) => [c.term, c]));
    this.columns = this.panes().flatMap((pane) => {
      const target = pane.findTarget();
      if (!target) return [];
      const column = known.get(target.term);
      known.delete(target.term);
      if (column) return [Object.assign(column, { pane })];
      return [{ pane, term: target.term, search: target.search, results: NONE, filtered: 0 }];
    });
    known.forEach(unwatch);
    if (!this.active || !this.columns.includes(this.active)) this.active = this.columns[0] ?? null;
    if (!this.listener) return;
    for (const column of this.columns) {
      column.stop ??= watchFindResults(column, (results) => {
        column.results = results;
        if (this.searching) return;
        // New output makes the search add-on select a match by itself.
        if (column !== this.active) release(column);
        this.report();
      });
    }
  }

  private start(query: string, direction: FindDirection, options: FindOptions): FindOutcome {
    const found: Column[] = [];
    let outcome: FindOutcome = "none";
    for (const column of this.columns) {
      const back = column === this.active ? null : keepPlace(column);
      const result = column.pane.find(query, direction, options);
      if (back) {
        release(column);
        back();
      }
      if (result === "found") found.push(column);
      if (result !== "none") outcome = result;
    }
    if (found.length > 0 && !found.includes(this.active!)) {
      this.active = found[0];
      this.active.pane.find(query, direction, options);
    }
    return outcome;
  }

  private step(query: string, direction: FindDirection, options: FindOptions): FindOutcome {
    const at = this.active;
    if (!at) return "none";
    const from = selectionStart(at);
    const back = keepPlace(at);
    const outcome = at.pane.find(query, direction, options);
    if (outcome === "invalid") return outcome;
    const to = selectionStart(at);
    const moved = from && to ? to.y - from.y || to.x - from.x : null;
    const wentRound = moved !== null && (direction === "next" ? moved <= 0 : moved >= 0);
    const next = outcome === "none" || wentRound ? this.columnAfter(at, direction) : null;
    if (!next) return outcome;
    release(at);
    back();
    this.active = next;
    return next.pane.find(query, direction, options);
  }

  // The next column with a match, going round. Null when no other has one.
  private columnAfter(at: Column, direction: FindDirection): Column | null {
    const i = this.columns.indexOf(at);
    const after = [...this.columns.slice(i + 1), ...this.columns.slice(0, i)];
    if (direction === "prev") after.reverse();
    return after.find((c) => c.results.count > 0) ?? null;
  }

  private report(): void {
    this.marked = this.active?.term.getSelection() ?? "";
    let count = 0;
    let index = -1;
    for (const column of this.columns) {
      if (column === this.active && column.results.index >= 0) index = count + column.results.index;
      count += column.results.count;
    }
    const capped = this.columns.some((c) => c.results.count >= FIND_RESULT_LIMIT);
    this.listener?.({ index, count, capped });
  }
}

function unwatch(column: Column): void {
  column.stop?.();
  column.stop = undefined;
}

// Leaves a column's matches marked, with none of them the current one.
function release({ term, search }: Column): void {
  term.clearSelection();
  search?.clearActiveDecoration();
}

// Call the result to scroll a column back to where it is now.
function keepPlace({ term }: Column): () => void {
  const top = term.buffer.active.viewportY;
  return () => {
    if (term.buffer.active.viewportY !== top) term.scrollToLine(top);
  };
}
