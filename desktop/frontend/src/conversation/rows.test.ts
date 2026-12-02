import { describe, expect, it } from "vitest";
import { changedFiles, conversationRows, dayLabel, lookupsLabel, sameRow } from "./rows";
import type { ConversationItem, ToolItem } from "./types";

const now = new Date(2026, 11, 2, 12, 0, 0).getTime();
const at = (minutes: number) => now + minutes * 60_000;
const prompt = (id: string, minutes?: number): ConversationItem => ({
  id, kind: "prompt", text: id, at: minutes === undefined ? undefined : at(minutes),
});
const text = (id: string, minutes?: number): ConversationItem => ({
  id, kind: "text", text: id, at: minutes === undefined ? undefined : at(minutes),
});
const tool = (id: string, what: ToolItem["what"], extra: Partial<ToolItem> = {}): ToolItem => ({
  id, kind: "tool", what, verb: "Read", state: "done", ...extra,
});
const kinds = (items: ConversationItem[], live = false) => conversationRows(items, live, now).map((row) => row.id);

describe("conversationRows", () => {
  it("folds a run of reads and searches, and leaves one on its own", () => {
    const items = [prompt("p"), tool("r1", "read"), tool("s1", "search"), text("t"), tool("r2", "read")];
    expect(kinds(items, true)).toEqual(["p", "lookups:r1", "t", "r2"]);
  });

  it("ends a finished turn before the next prompt, and the last only once the agent stopped", () => {
    const items = [prompt("p1", 0), text("t1", 3), prompt("p2", 4), text("t2", 5)];
    expect(kinds(items, true)).toEqual(["p1", "t1", "turnEnd:p1", "p2", "t2"]);
    const rows = conversationRows(items, false, now);
    expect(rows.at(-1)).toEqual({ kind: "turnEnd", id: "turnEnd:p2", end: { turn: "p2", worked: 60, files: undefined } });
  });

  it("adds a day divider where the date changes, and the first only when it isn't today", () => {
    expect(kinds([prompt("p", 0), text("t", 1)], true)).toEqual(["p", "t"]);
    const yesterday = [prompt("p", -24 * 60), text("t", 1)];
    expect(kinds(yesterday, true)).toEqual(["day:p", "p", "day:t", "t"]);
  });
});

describe("changedFiles", () => {
  it("adds up more than one edit by file", () => {
    const edit = (id: string, path: string, added?: number, removed?: number) =>
      tool(id, "edit", { path, subject: path.split("/").pop(), added, removed });
    expect(changedFiles([edit("a", "src/a.ts", 2, 1)])).toBeUndefined();
    expect(changedFiles([edit("a", "src/a.ts", 2, 1), edit("b", "src/a.ts", 3), edit("c", "b.ts")])).toEqual([
      { path: "src/a.ts", name: "a.ts", added: 5, removed: 1 },
      { path: "b.ts", name: "b.ts", added: undefined, removed: undefined },
    ]);
    expect(changedFiles([edit("a", "a.ts", 1), tool("b", "edit", { path: "b.ts", state: "failed" })])).toBeUndefined();
  });
});

describe("lookupsLabel", () => {
  it("counts reads and searches", () => {
    expect(lookupsLabel([tool("a", "read"), tool("b", "read")], false)).toBe("Read 2 files");
    expect(lookupsLabel([tool("a", "search"), tool("b", "search")], false)).toBe("Searched twice");
    expect(lookupsLabel([tool("a", "read"), tool("b", "search")], false)).toBe("Read 1 file, searched once");
    expect(lookupsLabel([tool("a", "read"), tool("b", "search", { state: "running" })], true)).toBe("Searching…");
  });
});

describe("dayLabel", () => {
  it("says today and yesterday", () => {
    expect(dayLabel(at(-60), now)).toBe("Today");
    expect(dayLabel(at(-24 * 60), now)).toBe("Yesterday");
  });
});

describe("sameRow", () => {
  it("matches rows built again from the same entries, and not a changed one", () => {
    const items = [prompt("p", 0), tool("r1", "read"), tool("r2", "read"), text("t", 2)];
    const before = conversationRows(items, false, now);
    const again = conversationRows([...items], false, now);
    expect(before.every((row, i) => sameRow(row, again[i]))).toBe(true);
    const changed = conversationRows([...items.slice(0, 3), text("t", 3)], false, now);
    expect(sameRow(before[2], changed[2])).toBe(false);
  });
});
