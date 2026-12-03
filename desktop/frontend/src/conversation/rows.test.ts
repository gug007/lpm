import { describe, expect, it } from "vitest";
import { changedFiles, conversationRows, dayLabel, gapLabel, livePlan, lookupsLabel, rowHolds, sameRow, workLabel } from "./rows";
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
    expect(kinds(items, true)).toEqual(["p", "steps:r1", "t", "steps:r2"]);
    const [, first, , second] = conversationRows(items, true, now);
    expect(first.kind === "steps" && first.steps.map((entry) => entry.id)).toEqual(["lookups:r1"]);
    expect(second.kind === "steps" && second.steps.map((entry) => entry.id)).toEqual(["r2"]);
  });

  it("puts neighbouring steps on one card, a subagent on its own", () => {
    const items = [
      prompt("p"),
      tool("e1", "edit"),
      tool("x1", "run"),
      tool("r1", "read"),
      tool("r2", "read"),
      tool("a1", "other", { agent: { kind: "Explore" } }),
      tool("e2", "edit"),
    ];
    const rows = conversationRows(items, true, now);
    expect(rows.map((row) => row.id)).toEqual(["p", "steps:e1", "a1", "steps:e2"]);
    expect(rows[1].kind === "steps" && rows[1].steps.map((entry) => entry.id)).toEqual(["e1", "x1", "lookups:r1"]);
    expect(rows[2].kind).toBe("agent");
  });

  it("breaks a run where the reader's new entries start", () => {
    const items = [prompt("p"), tool("e1", "edit"), tool("e2", "edit"), tool("e3", "edit")];
    expect(conversationRows(items, true, now, "e2").map((row) => row.id)).toEqual(["p", "steps:e1", "steps:e2"]);
  });

  it("folds a finished turn's work up to its answer, and leaves the live one open", () => {
    const items = [
      prompt("p", 0),
      text("t0", 1),
      tool("e1", "edit", { path: "a.ts", at: at(2) }),
      tool("x1", "run", { at: at(3) }),
      text("t", 4),
    ];
    expect(kinds(items, true)).toEqual(["p", "t0", "steps:e1", "t"]);
    const rows = conversationRows(items, false, now);
    expect(rows.map((row) => row.id)).toEqual(["p", "work:p", "t"]);
    const work = rows[1].kind === "work" ? rows[1].work : null;
    expect(work && { ...work, rows: work.rows.map((row) => row.id) }).toEqual({
      turn: "p", worked: 240, steps: 2, edited: 1, ran: 1, rows: ["t0", "steps:e1"],
    });
  });

  it("folds up to the last step when a turn ended without words, and not a lone step", () => {
    const ended = [prompt("p"), tool("e1", "edit"), tool("e2", "edit"), { id: "n", kind: "notice", text: "Interrupted" } as const];
    expect(kinds(ended)).toEqual(["p", "work:p", "n"]);
    expect(kinds([prompt("p"), tool("e1", "edit"), text("t")])).toEqual(["p", "steps:e1", "t"]);
  });

  it("leaves the time worked to the work line, and the changed files under the turn", () => {
    const edit = (id: string) => tool(id, "edit", { path: `${id}.ts`, added: 1, at: at(2) });
    const rows = conversationRows([prompt("p", 0), edit("a"), edit("b"), text("t", 3)], false, now);
    expect(rows.at(-1)).toMatchObject({ kind: "turnEnd", end: { turn: "p", worked: undefined } });
  });

  it("pins the live turn's newest to-do list, and leaves a finished turn its last", () => {
    const todos = (n: number) => [{ text: `step ${n}`, state: "active" as const }];
    const items = [prompt("p"), tool("d1", "other", { todos: todos(1) }), tool("e1", "edit"), tool("d2", "other", { todos: todos(2) }), tool("e2", "edit")];
    expect(kinds(items, true)).toEqual(["p", "steps:e1"]);
    expect(livePlan(items)).toEqual(todos(2));
    expect(livePlan([...items, prompt("p2")])).toBeNull();
    const done = conversationRows([...items, text("t")], false, now);
    const work = done[1].kind === "work" ? done[1].work : null;
    expect(work?.rows.map((row) => row.id)).toEqual(["steps:e1", "d2", "steps:e2"]);
    expect(work?.steps).toBe(2);
  });

  it("marks a prompt over an hour after what came before, unless the day changed", () => {
    const items = [prompt("p1", 0), text("t1", 1), prompt("p2", 125), text("t2", 126)];
    const rows = conversationRows(items, true, now);
    expect(rows.map((row) => row.id)).toEqual(["p1", "t1", "turnEnd:p1", "gap:p2", "p2", "t2"]);
    expect(rows[3]).toMatchObject({ hours: 2 });
    expect(kinds([prompt("p1", 0), text("t1", 30), prompt("p2", 80)], true)).not.toContain("gap:p2");
  });

  it("ends a finished turn before the next prompt, and the last only once the agent stopped", () => {
    const items = [prompt("p1", 0), text("t1", 3), prompt("p2", 4), text("t2", 5)];
    expect(kinds(items, true)).toEqual(["p1", "t1", "turnEnd:p1", "p2", "t2"]);
    const rows = conversationRows(items, false, now);
    expect(rows.at(-1)).toEqual({ kind: "turnEnd", id: "turnEnd:p2", end: { turn: "p2", worked: 60, files: undefined } });
  });

  it("marks a finished turn's last words as its reply, and the live turn's none", () => {
    const items = [prompt("p1"), text("t0"), tool("e1", "edit"), text("t1"), prompt("p2"), text("t2")];
    const replies = (live: boolean) =>
      conversationRows(items, live, now).flatMap((row) => (row.kind === "item" && row.reply ? [row.id] : []));
    expect(replies(true)).toEqual(["t1"]);
    expect(replies(false)).toEqual(["t1", "t2"]);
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

describe("workLabel", () => {
  it("counts steps, files and commands, leaving out what's none", () => {
    expect(workLabel({ steps: 14, edited: 3, ran: 4 })).toBe("14 steps, edited 3 files, ran 4 commands");
    expect(workLabel({ steps: 1, edited: 1, ran: 0 })).toBe("1 step, edited 1 file");
    expect(gapLabel(1)).toBe("An hour later");
    expect(gapLabel(3)).toBe("3 hours later");
  });
});

describe("rowHolds", () => {
  it("finds an entry folded into a turn's work", () => {
    const rows = conversationRows([prompt("p", 0), tool("r1", "read"), tool("e1", "edit"), text("t", 2)], false, now);
    expect(rows.find((row) => rowHolds(row, "r1"))?.id).toBe("work:p");
    expect(rows.find((row) => rowHolds(row, "t"))?.id).toBe("t");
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
