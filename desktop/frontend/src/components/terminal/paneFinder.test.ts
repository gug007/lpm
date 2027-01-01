// @vitest-environment happy-dom
import type { SearchAddon } from "@xterm/addon-search";
import type { Terminal } from "@xterm/xterm";
import { beforeEach, describe, expect, it } from "vitest";
import { PaneFinder, type Findable } from "./paneFinder";
import type { FindResults } from "./terminalFind";

const OPTIONS = { caseSensitive: false, regex: false };

/** A terminal and its search add-on, stepping and selecting as the real ones do. */
function column(lines: string[]) {
  let at: { x: number; y: number; length: number } | null = null;
  let changed: (e: { resultIndex: number; resultCount: number }) => void = () => {};
  let last = "";
  const active = { viewportY: 0 };
  const places = (query: string) =>
    lines.flatMap((line, y) => (query && line.includes(query) ? [{ x: line.indexOf(query), y, length: query.length }] : []));
  const term = {
    buffer: { active },
    options: {},
    clearSelection: () => void (at = null),
    getSelection: () => (at ? lines[at.y].slice(at.x, at.x + at.length) : ""),
    getSelectionPosition: () => (at ? { start: { x: at.x, y: at.y }, end: { x: at.x + at.length, y: at.y } } : undefined),
    scrollToLine: (line: number) => void (active.viewportY = line),
  };
  const search = {
    clearActiveDecoration: () => {},
    onDidChangeResults: (fn: typeof changed) => {
      changed = fn;
      return { dispose: () => void (changed = () => {}) };
    },
  };
  const mark = (query: string) => {
    const found = places(query);
    changed({ resultIndex: found.findIndex((p) => p.x === at?.x && p.y === at.y), resultCount: found.length });
  };
  const counts: { filter: string | null } = { filter: null };
  const pane = (): Findable => ({
    find(query, direction) {
      const found = places(query);
      const step = query === last ? 1 : 0;
      last = query;
      const from = at;
      at = !from
        ? (direction === "next" ? found[0] : found.at(-1)) ?? null
        : direction === "next"
          ? (found.find((p) => p.y >= from.y + step) ?? found[0] ?? null)
          : (found.findLast((p) => p.y < from.y) ?? found.at(-1) ?? null);
      if (at) active.viewportY = at.y;
      mark(query);
      return at ? "found" : "none";
    },
    clearSearch: () => {},
    setFilter(query, onCount) {
      counts.filter = query;
      onCount?.(places(query ?? "").length);
    },
    findTarget: () => ({ term: term as unknown as Terminal, search: search as unknown as SearchAddon }),
  });
  return {
    pane,
    active,
    counts,
    selected: () => at?.y ?? null,
    select: (y: number, text: string) => void (at = { x: lines[y].indexOf(text), y, length: text.length }),
    // New output: the add-on marks again and selects a match, asked or not.
    print(line: string) {
      lines.push(line);
      at ??= places(last).at(-1) ?? null;
      mark(last);
    },
  };
}

let web: ReturnType<typeof column>;
let api: ReturnType<typeof column>;
let results: FindResults;
let finder: PaneFinder;
const find = (query: string, direction: "next" | "prev" = "next") => finder.find(query, direction, OPTIONS);
const current = () => [web.selected(), api.selected(), `${results.index + 1} of ${results.count}`];

beforeEach(() => {
  web = column(["ready", "req_1 GET", "idle", "req_1 done"]);
  api = column(["boot", "req_1 started", "req_2 started"]);
  finder = new PaneFinder(() => [web.pane(), api.pane()]);
  finder.watch((r) => void (results = r));
});

describe("PaneFinder", () => {
  it("counts every column, and steps through one before the next", () => {
    expect(find("req_1")).toBe("found");
    expect(current()).toEqual([1, null, "1 of 3"]);
    find("req_1");
    expect(current()).toEqual([3, null, "2 of 3"]);
    find("req_1");
    expect(current()).toEqual([null, 1, "3 of 3"]);
    find("req_1");
    expect(current()).toEqual([1, null, "1 of 3"]);
    find("req_1", "prev");
    expect(current()).toEqual([null, 1, "3 of 3"]);
    find("req_1", "prev");
    expect(current()).toEqual([3, null, "2 of 3"]);
  });

  it("starts in the first column that has a match", () => {
    expect(find("req_2")).toBe("found");
    expect(current()).toEqual([null, 2, "1 of 1"]);
    expect(find("nowhere")).toBe("none");
    expect(results).toMatchObject({ index: -1, count: 0 });
  });

  it("leaves the columns it isn't in where they were scrolled to", () => {
    api.active.viewportY = 2;
    find("req_1");
    expect(api.active.viewportY).toBe(2);
    find("req_1");
    find("req_1");
    expect(web.active.viewportY).toBe(3);
  });

  it("stays on its match as another column prints more", () => {
    find("req_1");
    api.print("req_1 finished");
    expect(current()).toEqual([1, null, "1 of 4"]);
  });

  it("filters every column by the same text and adds up the lines", () => {
    let count = 0;
    finder.filter("req_1", (n) => (count = n));
    expect([web.counts.filter, api.counts.filter, count]).toEqual(["req_1", "req_1", 3]);
    finder.clear();
    expect([web.counts.filter, api.counts.filter]).toEqual([null, null]);
  });

  it("looks for what is selected, from there on, but not for its own match", () => {
    expect(finder.selectedText()).toBe("");
    api.select(1, "req_1");
    expect(finder.selectedText()).toBe("req_1");
    find("req_1");
    expect(current()).toEqual([null, 1, "3 of 3"]);
    expect(finder.selectedText()).toBe("");
  });

  it("takes in a service that starts while it is open", () => {
    const worker = column(["req_1 queued"]);
    finder = new PaneFinder(() => [web.pane(), ...(results.count > 0 ? [worker.pane()] : [])]);
    finder.watch((r) => void (results = r));
    find("req_1");
    find("ready");
    find("req_1");
    expect(results.count).toBe(3);
  });
});
