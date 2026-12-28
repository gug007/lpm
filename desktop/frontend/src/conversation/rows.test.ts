import { describe, expect, it } from "vitest";
import { changedFiles, commandsLabel, conversationRows, dayLabel, gapLabel, livePlan, lookupsLabel, rowHolds, sameRow, workParts, type ConversationRow } from "./rows";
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
const kinds = (items: ConversationItem[], live = false) => conversationRows(items, live, { now }).map((row) => row.id);

describe("conversationRows", () => {
  it("folds a run of reads and searches, and leaves one on its own", () => {
    const items = [prompt("p"), tool("r1", "read"), tool("s1", "search"), text("t"), tool("r2", "read")];
    expect(kinds(items, true)).toEqual(["p", "steps:r1", "t", "steps:r2"]);
    const [, first, , second] = conversationRows(items, true, { now });
    expect(first.kind === "steps" && first.steps.map((entry) => entry.id)).toEqual(["lookups:r1"]);
    expect(second.kind === "steps" && second.steps.map((entry) => entry.id)).toEqual(["r2"]);
  });

  it("keeps a thought between reads in their run, and out of the turn's count", () => {
    const think = (id: string) => tool(id, "think", { verb: "Thought for 9s" });
    const items = [prompt("p"), think("k0"), tool("r1", "read"), think("k1"), tool("r2", "read"), tool("e1", "edit")];
    const [, steps] = conversationRows(items, true, { now });
    expect(steps.kind === "steps" && steps.steps.map((entry) => entry.id)).toEqual(["k0", "lookups:r1", "e1"]);
    const lookups = steps.kind === "steps" ? steps.steps[1] : null;
    expect(lookups?.kind === "lookups" && lookups.calls.map((call) => call.id)).toEqual(["r1", "k1", "r2"]);
    expect(lookupsLabel([tool("r1", "read"), think("k1")], false)).toBe("Read 1 file");
    const lone = [prompt("p"), tool("r1", "read"), think("k1"), tool("e1", "edit")];
    const [, card] = conversationRows(lone, true, { now });
    expect(card.kind === "steps" && card.steps.map((entry) => entry.id)).toEqual(["r1", "k1", "e1"]);
    const done = conversationRows([...items, text("t", 0)], false, { now });
    const work = done[1].kind === "work" ? done[1].work : null;
    expect(work?.steps).toBe(3);
    expect(kinds([prompt("p"), think("k0"), text("a"), think("k1"), text("b")])).not.toContain("work:p");
  });

  it("folds commands run one after another once they're over, the running one on its own line", () => {
    const run = (id: string, extra: Partial<ToolItem> = {}) => tool(id, "run", { verb: "Ran", ...extra });
    const think = tool("k1", "think", { verb: "Thought for 20s" });
    const items = [prompt("p"), run("x1"), run("x2", { state: "failed" }), think, run("x3"), run("x4", { verb: "Running", state: "running" })];
    const [, steps] = conversationRows(items, true, { now });
    expect(steps.kind === "steps" && steps.steps.map((entry) => entry.id)).toEqual(["commands:x1", "x4"]);
    const commands = steps.kind === "steps" ? steps.steps[0] : null;
    expect(commands?.kind === "commands" && commands.calls.map((call) => call.id)).toEqual(["x1", "x2", "k1", "x3"]);
    expect(commandsLabel(commands?.kind === "commands" ? commands.calls : [])).toBe("Ran 3 commands");
    const lone = [prompt("p"), run("x1"), think, tool("r1", "read")];
    const [, card] = conversationRows(lone, true, { now });
    expect(card.kind === "steps" && card.steps.map((entry) => entry.id)).toEqual(["x1", "k1", "r1"]);
    const split = conversationRows([prompt("p"), run("x1"), run("x2"), run("x3"), run("x4")], true, { now, splitAt: "x3" });
    expect(split.map((row) => row.kind === "steps" && row.steps.map((entry) => entry.id))).toEqual([
      false,
      ["commands:x1"],
      ["commands:x3"],
    ]);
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
    const rows = conversationRows(items, true, { now });
    expect(rows.map((row) => row.id)).toEqual(["p", "steps:e1", "a1", "steps:e2"]);
    expect(rows[1].kind === "steps" && rows[1].steps.map((entry) => entry.id)).toEqual(["e1", "x1", "lookups:r1"]);
    expect(rows[2].kind).toBe("agent");
  });

  it("draws subagents sent off together as one card, and one alone as its own", () => {
    const agent = (id: string) => tool(id, "other", { agent: { kind: "Explore" } });
    const rows = conversationRows([prompt("p"), agent("a1"), agent("a2"), agent("a3"), tool("r1", "read"), agent("a4")], true, { now });
    expect(rows.map((row) => row.id)).toEqual(["p", "agents:a1", "steps:r1", "a4"]);
    expect(rows[1].kind === "agents" && rows[1].items.map((item) => item.id)).toEqual(["a1", "a2", "a3"]);
    expect(rowHolds(rows[1], "a2")).toBe(true);
  });

  it("draws a finished turn's neighbouring edits as one line, and the live turn's each on its own", () => {
    const edit = (id: string, extra: Partial<ToolItem> = {}) => tool(id, "edit", { path: `${id}.ts`, ...extra });
    const items = [prompt("p"), edit("e1"), edit("e2"), edit("e3", { state: "failed" }), edit("e4"), tool("x1", "run"), text("t")];
    const rows = conversationRows(items, false, { now });
    const work = rows[1].kind === "work" ? rows[1].work : null;
    const steps = work?.rows[0];
    expect(steps?.kind === "steps" && steps.steps.map((entry) => entry.id)).toEqual(["edits:e1", "e3", "e4", "x1"]);
    const live = conversationRows(items.slice(0, -1), true, { now });
    expect(live[1].kind === "steps" && live[1].steps.map((entry) => entry.id)).toEqual(["e1", "e2", "e3", "e4", "x1"]);
  });

  it("says under a finished turn's reply what the turn ran on", () => {
    const turn = { model: "claude-fable-5-2", effort: "high" };
    const items: ConversationItem[] = [{ id: "p", kind: "prompt", text: "p", turn }, tool("e1", "edit"), tool("x1", "run"), text("t", 5)];
    expect(conversationRows(items, false, { now }).find((row) => row.id === "t")).toMatchObject({ reply: true, meta: { turn, at: at(5) } });
    expect(conversationRows(items, true, { now }).find((row) => row.id === "t")).not.toHaveProperty("meta");
  });

  it("marks the newest reply, and none while its turn is still going", () => {
    const items = [prompt("p1"), text("t1"), prompt("p2"), text("t2")];
    const latest = (rows: ConversationRow[]) => rows.filter((row) => row.kind === "item" && row.latest).map((row) => row.id);
    expect(latest(conversationRows(items, false, { now }))).toEqual(["t2"]);
    expect(latest(conversationRows(items, true, { now }))).toEqual(["t1"]);
  });

  it("breaks a run where the reader's new entries start", () => {
    const items = [prompt("p"), tool("e1", "edit"), tool("e2", "edit"), tool("e3", "edit")];
    expect(conversationRows(items, true, { now, splitAt: "e2" }).map((row) => row.id)).toEqual(["p", "steps:e1", "steps:e2"]);
  });

  it("draws a turn the reader is in as it was while it went on", () => {
    const items = [prompt("p"), text("t0"), tool("e1", "edit"), tool("x1", "run"), text("t")];
    const then = [...items, prompt("q"), tool("e2", "edit")];
    const live = conversationRows(items, true, { now });
    const unfolded = new Set(["p"]);
    expect(conversationRows(then, true, { now, unfolded }).slice(0, live.length)).toEqual(live);
    expect(conversationRows(items, false, { now, unfolded })).toEqual(live);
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
    const rows = conversationRows(items, false, { now });
    expect(rows.map((row) => row.id)).toEqual(["p", "work:p", "t"]);
    expect(rows[2]).toMatchObject({ meta: { worked: 240, workLine: true } });
    const work = rows[1].kind === "work" ? rows[1].work : null;
    expect(work && { ...work, rows: work.rows.map((row) => row.id) }).toEqual({
      worked: 240, steps: 2, agents: 0, read: 0, searched: 0, edited: 1, ran: 1, other: 0, failed: 0, fixed: 0, stuck: false,
      rows: ["t0", "steps:e1"],
    });
  });

  it("counts the steps a finished turn left failed, and those put right", () => {
    const items = [
      prompt("p"),
      tool("x1", "run", { subject: "npm test", state: "failed" }),
      tool("x2", "run", { subject: "npm run lint", state: "failed" }),
      tool("x3", "run", { subject: "npm test" }),
      text("t"),
    ];
    const rows = conversationRows(items, false, { now });
    const work = rows[1].kind === "work" ? rows[1].work : null;
    expect(work).toMatchObject({ failed: 1, fixed: 1, stuck: false });
    const ended = conversationRows([...items.slice(0, 3), text("t")], false, { now })[1];
    expect(ended.kind === "work" && ended.work).toMatchObject({ failed: 2, fixed: 0, stuck: true });
  });

  it("keeps a reply written in pieces out of the fold, as one entry", () => {
    const items = [prompt("p"), text("t0"), tool("e1", "edit"), tool("x1", "run"), text("t1"), text("t2")];
    const rows = conversationRows(items, false, { now });
    expect(rows.map((row) => row.id)).toEqual(["p", "work:p", "t2"]);
    const work = rows[1].kind === "work" ? rows[1].work : null;
    expect(work?.rows.map((row) => row.id)).toEqual(["t0", "steps:e1"]);
    expect(rows[2]).toMatchObject({ kind: "item", reply: true, lead: [items[4]] });
    expect(rowHolds(rows[2], "t1")).toBe(true);
    expect(kinds(items, true)).toEqual(["p", "t0", "steps:e1", "t1", "t2"]);
  });

  it("folds up to the last step when a turn ended without words, and not a lone step", () => {
    const ended = [prompt("p"), tool("e1", "edit"), tool("e2", "edit"), { id: "n", kind: "notice", text: "Interrupted" } as const];
    expect(kinds(ended)).toEqual(["p", "work:p", "n"]);
    expect(kinds([prompt("p"), tool("e1", "edit"), text("t")])).toEqual(["p", "steps:e1", "t"]);
  });

  it("says what a turn came to on its reply's line, and under a turn with no reply", () => {
    const edit = (id: string) => tool(id, "edit", { path: `${id}.ts`, added: 1, at: at(2) });
    const rows = conversationRows([prompt("p", 0), edit("a"), text("t", 3)], false, { now });
    expect(rows.map((row) => row.kind)).not.toContain("turnEnd");
    expect(rows.at(-1)).toMatchObject({
      kind: "item",
      meta: { worked: 180, files: [{ path: "a.ts", name: "a.ts", added: 1 }] },
    });
    expect(rows.at(-1)).not.toHaveProperty("meta.workLine");
    const silent = conversationRows([prompt("p", 0), edit("a"), edit("b")], false, { now });
    expect(silent.at(-1)).toMatchObject({ kind: "turnEnd", end: { worked: undefined } });
    expect(silent.at(-1)?.kind === "turnEnd" && silent.at(-1)).toMatchObject({ end: { files: [{ path: "a.ts" }, { path: "b.ts" }] } });
  });

  it("offers undoing a turn lpm saved the files before, on its reply's line or under it", () => {
    const saved = { ...prompt("p", 0), checkpoint: "c1" } as ConversationItem;
    const undo = { checkpoint: "c1", prompt: "p" };
    const replied = conversationRows([saved, tool("a", "edit", { path: "a.ts" }), text("t", 3)], false, { now });
    expect(replied.at(-1)).toMatchObject({ kind: "item", meta: { undo } });
    const silent = conversationRows([saved, tool("a", "edit", { path: "a.ts" })], false, { now });
    expect(silent.at(-1)).toMatchObject({ kind: "turnEnd", end: { undo } });
    const unsaved = conversationRows([prompt("p", 0), tool("a", "edit", { path: "a.ts" }), text("t", 3)], false, { now });
    expect(unsaved.at(-1)).not.toHaveProperty("meta.undo");
  });

  it("doesn't time a turn by the start of a step that ran on into the next", () => {
    const items = [prompt("p1", 0), text("t", 1), tool("a", "run", { at: at(2) }), prompt("p2", 4), text("t2", 5)];
    const rows = conversationRows(items, false, { now });
    expect(rows.find((row) => row.id === "t")).toMatchObject({ meta: { at: at(1) } });
    expect(rows.find((row) => row.id === "t")).not.toHaveProperty("meta.worked");
    expect(rows.find((row) => row.id === "t2")).toHaveProperty("meta.worked", 60);
    const ran = [prompt("p1", 0), tool("e", "edit"), tool("x", "run", { at: at(2) }), prompt("p2", 4)];
    const folded = conversationRows(ran, false, { now }).find((row) => row.kind === "work");
    expect(folded?.kind === "work" && folded.work.worked).toBeUndefined();
  });

  it("pins the live turn's newest to-do list, and leaves a finished turn its last", () => {
    const todos = (n: number) => [{ text: `step ${n}`, state: "active" as const }];
    const items = [prompt("p"), tool("d1", "other", { todos: todos(1) }), tool("e1", "edit"), tool("d2", "other", { todos: todos(2) }), tool("e2", "edit")];
    expect(kinds(items, true)).toEqual(["p", "steps:e1"]);
    expect(livePlan(items)).toEqual({ id: "d2", todos: todos(2) });
    expect(livePlan([...items, prompt("p2")])).toBeNull();
    const done = conversationRows([...items, text("t")], false, { now });
    const work = done[1].kind === "work" ? done[1].work : null;
    expect(work?.rows.map((row) => row.id)).toEqual(["steps:e1", "d2", "steps:e2"]);
    expect(work?.steps).toBe(2);
  });

  it("marks a prompt over an hour after what came before, unless the day changed", () => {
    const items = [prompt("p1", 0), text("t1", 1), prompt("p2", 125), text("t2", 126)];
    const rows = conversationRows(items, true, { now });
    expect(rows.map((row) => row.id)).toEqual(["p1", "t1", "gap:p2", "p2", "t2"]);
    expect(rows[2]).toMatchObject({ hours: 2 });
    expect(kinds([prompt("p1", 0), text("t1", 30), prompt("p2", 80)], true)).not.toContain("gap:p2");
  });

  it("ends the last turn only once the agent stopped, and not one a prompt was sent into", () => {
    const items = [prompt("p1", 0), tool("r1", "run", { at: at(3) }), prompt("p2", 4), tool("r2", "run", { at: at(5) })];
    expect(kinds(items, true)).toEqual(["p1", "steps:r1", "p2", "steps:r2"]);
    const rows = conversationRows(items, false, { now });
    expect(rows.at(-1)).toEqual({ kind: "turnEnd", id: "turnEnd:p2", end: { worked: 60, files: undefined } });
  });

  it("starts a turn where teammates' messages wake the agent, which keeps its stats", () => {
    const woke: ConversationItem = {
      id: "w",
      kind: "teammate",
      at: at(4),
      messages: [{ from: "ios-port", color: "blue", state: "finished", text: "Tests pass." }],
      turn: { model: "claude-opus-5-5" },
    };
    const items = [
      prompt("p1", 0),
      tool("e1", "edit"),
      tool("x0", "run"),
      text("t1", 3),
      woke,
      tool("x1", "run"),
      tool("x2", "run"),
      text("t2", 5),
    ];
    expect(kinds(items, true)).toEqual(["p1", "work:p1", "t1", "w", "steps:x1", "t2"]);
    const rows = conversationRows(items, false, { now });
    expect(rows.map((row) => row.id)).toContain("work:w");
    const reply = rows.find((row) => row.id === "t2");
    expect(reply?.kind === "item" && reply.meta?.turn).toEqual({ model: "claude-opus-5-5" });
    expect(livePlan([...items, tool("d", "other", { todos: [] })])).toBeNull();
  });

  it("starts a turn where background work that ended wakes the agent, so the answer before it stays out", () => {
    const turn = { model: "claude-opus-5-5" };
    const back: ConversationItem = { id: "b", kind: "notice", notice: "background", text: "Background command finished", at: at(4), turn };
    const items = [prompt("p1", 0), text("started", 1), prompt("p2", 2), text("four", 3), back, tool("x1", "run"), tool("x2", "run"), text("t2", 5)];
    const rows = conversationRows(items, false, { now });
    expect(rows.map((row) => row.id)).toEqual(["p1", "started", "p2", "four", "b", "work:b", "t2"]);
    const reply = (id: string) => rows.find((row) => row.id === id);
    expect([reply("four"), reply("t2")].map((row) => row?.kind === "item" && row.reply)).toEqual([true, true]);
    expect([reply("four"), reply("t2")].map((row) => row?.kind === "item" && row.meta?.turn)).toEqual([undefined, turn]);
    expect(kinds([...items.slice(0, 5)], true).at(-1)).toBe("b");
  });

  it("marks a finished turn's last words as its reply, and the live turn's none", () => {
    const items = [prompt("p1"), text("t0"), tool("e1", "edit"), text("t1"), prompt("p2"), text("t2")];
    const replies = (live: boolean) =>
      conversationRows(items, live, { now }).flatMap((row) => (row.kind === "item" && row.reply ? [row.id] : []));
    expect(replies(true)).toEqual(["t1"]);
    expect(replies(false)).toEqual(["t1", "t2"]);
  });

  it("adds a day divider where the date changes, and the first only when it isn't today", () => {
    expect(kinds([prompt("p", 0), text("t", 1)], true)).toEqual(["p", "t"]);
    const yesterday = [prompt("p", -24 * 60), text("t", 1)];
    expect(kinds(yesterday, true)).toEqual(["day:p", "p", "day:t", "t"]);
  });

  it("names a day again once it's over", () => {
    const items = [prompt("p", -24 * 60), prompt("t", 1)];
    const [, , today] = conversationRows(items, false, { now });
    const [, , past] = conversationRows(items, false, { now: at(24 * 60) });
    expect([today, past].map((row) => row.kind === "day" && row.label)).toEqual(["Today", "Yesterday"]);
    expect(sameRow(today, past)).toBe(false);
  });
});

describe("changedFiles", () => {
  it("adds up more than one edit by file", () => {
    const edit = (id: string, path: string, added?: number, removed?: number) =>
      tool(id, "edit", { path, subject: path.split("/").pop(), added, removed });
    expect(changedFiles([edit("a", "src/a.ts", 2, 1)])).toBeUndefined();
    expect(changedFiles([edit("a", "src/a.ts", 2, 1), edit("b", "src/a.ts", 3), edit("c", "b.ts")])).toEqual([
      { path: "src/a.ts", name: "a.ts", added: 5, removed: 1, edits: ["a", "b"] },
      { path: "b.ts", name: "b.ts", added: undefined, removed: undefined, edits: ["c"] },
    ]);
    expect(changedFiles([edit("a", "a.ts", 1), tool("b", "edit", { path: "b.ts", state: "failed" })])).toBeUndefined();
  });

  it("marks a file the turn made as new, its lines counted as added", () => {
    const made = tool("m", "edit", { path: "src/New.astro", subject: "New.astro", verb: "Created", added: 8 });
    expect(changedFiles([made, tool("e", "edit", { path: "a.ts", subject: "a.ts", added: 1 })])?.[0]).toEqual({
      path: "src/New.astro", name: "New.astro", added: 8, removed: undefined, created: true, edits: ["m"],
    });
  });

  it("marks every file of a turn undone whole, and none once it's back", () => {
    const edits = ["a.ts", "b.ts"].map((path) => tool(path, "edit", { path, subject: path, verb: "Created", added: 4 }));
    const undone = (undoneFiles?: string[]) =>
      changedFiles([{ id: "p", kind: "prompt", text: "Make them", undoneFiles }, ...edits])?.map((file) => file.undone);
    expect(undone(["a.ts", "b.ts"])).toEqual([true, true]);
    expect(undone(["b.ts"])).toEqual([undefined, true]);
    expect(undone()).toEqual([undefined, undefined]);
  });
});

describe("workParts", () => {
  const work = { steps: 0, agents: 0, read: 0, searched: 0, edited: 0, ran: 0, other: 0, failed: 0, fixed: 0, stuck: false };
  const words = (counts: Partial<typeof work>) => workParts({ ...work, ...counts }).map((part) => part.text);
  it("says what the work did a kind at a time, leaving out what's none", () => {
    expect(words({ agents: 1, read: 3, searched: 1, edited: 5, ran: 2 })).toEqual([
      "1 agent", "read 3", "searched 1", "edited 5", "ran 2",
    ]);
    expect(words({ agents: 2, other: 4 })).toEqual(["2 agents", "4 more"]);
    expect(gapLabel(1)).toBe("An hour later");
    expect(gapLabel(3)).toBe("3 hours later");
  });
});

describe("rowHolds", () => {
  it("finds an entry folded into a turn's work", () => {
    const rows = conversationRows([prompt("p", 0), tool("r1", "read"), tool("e1", "edit"), text("t", 2)], false, { now });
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
    const before = conversationRows(items, false, { now });
    const again = conversationRows([...items], false, { now });
    expect(before.every((row, i) => sameRow(row, again[i]))).toBe(true);
    const changed = conversationRows([...items.slice(0, 3), text("t", 3)], false, { now });
    expect(sameRow(before[2], changed[2])).toBe(false);
  });
});

describe("a stopped turn", () => {
  const stop = { id: "n", kind: "notice", text: "Interrupted", notice: "interrupted" } as const;
  const todos = [
    { text: "Read it", state: "done" as const },
    { text: "Lock it", state: "active" as const },
    { text: "Test it", state: "pending" as const },
  ];

  it("says how long it ran once, at the stop, and still offers to undo it", () => {
    const ran = [prompt("p", 0), tool("r", "run", { state: "failed", at: at(1) }), { ...stop, at: at(2) }];
    const kinds = (items: ConversationItem[]) => conversationRows(items, false, { now }).map((row) => row.kind);
    expect(kinds(ran)).not.toContain("turnEnd");
    const saved = [{ ...prompt("p", 0), checkpoint: "c" }, ...ran.slice(1)];
    const end = conversationRows(saved, false, { now }).at(-1);
    expect(end).toMatchObject({ kind: "turnEnd", end: { worked: undefined, undo: { checkpoint: "c" } } });
  });

  it("recaps its to-dos, its edits and what was next at the stop, and nowhere else", () => {
    const items = [
      prompt("p", 0),
      tool("d", "other", { todos }),
      tool("e", "edit", { path: "a.ts", added: 2, at: at(1) }),
      text("t", 2),
      stop,
    ];
    const rows = conversationRows(items, false, { now });
    const notice = rows.find((row) => row.id === "n");
    expect(notice).toMatchObject({
      recap: { prompt: items[0], todos: { done: 1, total: 3 }, next: "Lock it", files: [{ path: "a.ts" }] },
    });
    expect(rows.map((row) => row.kind)).not.toContain("turnEnd");
    const reply = rows.find((row) => row.id === "t");
    expect(reply?.kind === "item" && reply.meta?.files).toBeUndefined();
  });

  it("is a plain stop when it did nothing to recap, or went on after", () => {
    const rows = conversationRows([prompt("p", 0), tool("r", "run"), stop], false, { now });
    expect(rows.find((row) => row.id === "n")).not.toHaveProperty("recap");
    const later = conversationRows([prompt("p", 0), tool("e", "edit", { path: "a.ts" }), stop, text("t")], false, { now });
    expect(JSON.stringify(later)).not.toContain("recap");
  });
});
