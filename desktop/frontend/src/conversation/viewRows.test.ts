import { describe, expect, it } from "vitest";
import { conversationRows, rowHolds } from "./rows";
import type { ConversationItem, ToolItem } from "./types";
import { rowAt, standIn, viewRows } from "./viewRows";

const prompt = (id: string): ConversationItem => ({ id, kind: "prompt", text: id });
const text = (id: string): ConversationItem => ({ id, kind: "text", text: id });
const tool = (id: string, what: ToolItem["what"], extra: Partial<ToolItem> = {}): ToolItem => ({
  id, kind: "tool", what, verb: "Did", state: "done", ...extra,
});

const turn: ConversationItem[] = [
  prompt("p1"), tool("r1", "read"), tool("r2", "read"), text("m1"), tool("e1", "edit", { path: "a.ts" }), tool("x1", "run"), text("a1"),
];
const next: ConversationItem[] = [prompt("p2"), tool("x2", "run"), text("a2")];
const rows = conversationRows([...turn, ...next], false);
const none = () => undefined;
const ids = (of: { id: string }[]) => of.map((row) => row.id);

describe("viewRows", () => {
  it("draws today's rows, untouched, in the normal view", () => {
    expect(viewRows(rows, "normal", none)).toBe(rows);
  });

  it("leaves the prompts and the answers in the focus view", () => {
    expect(ids(viewRows(rows, "focus", none))).toEqual(["p1", "a1", "p2", "a2"]);
    expect(ids(viewRows(rows, "focus", (id) => id === "work:p1"))).toEqual(["p1", "work:p1", "a1", "p2", "a2"]);
  });

  it("leaves how long a turn took to its reply in the focus view", () => {
    const timed = conversationRows(turn.map((item, i) => ({ ...item, at: i * 1000 })), false);
    const reply = (of: typeof rows) => of.flatMap((row) => (row.kind === "item" && row.reply ? [row.meta] : []))[0];
    expect(reply(timed)).toMatchObject({ worked: 6, workLine: true });
    expect(reply(viewRows(timed, "focus", none))?.workLine).toBeUndefined();
  });

  it("keeps what isn't work in the focus view: a plan to approve, a stop, a turn that only changed files", () => {
    const items: ConversationItem[] = [
      prompt("p"), tool("plan", "other", { plan: "# Do it" }), tool("s", "other", { agent: {} } as Partial<ToolItem>),
      tool("e1", "edit", { path: "a.ts" }), tool("e2", "edit", { path: "b.ts" }),
    ];
    const shown = viewRows(conversationRows(items, false), "focus", none);
    expect(shown.map((row) => row.kind)).toEqual(["item", "proposal", "turnEnd"]);
  });

  it("draws each step as a row of its own under its turn's line in the detailed view", () => {
    const shown = viewRows(rows, "detailed", none);
    expect(ids(shown)).toEqual(["p1", "work:p1", "steps:r1", "steps:r2", "m1", "steps:e1", "steps:x1", "a1", "p2", "steps:x2", "a2"]);
    expect(shown.filter((row) => row.inWork)).toHaveLength(5);
    expect(shown.flatMap((row) => (row.kind === "steps" ? [row.joins] : []))).toEqual([
      { above: false, below: true },
      { above: true, below: false },
      { above: false, below: true },
      { above: true, below: false },
      { above: false, below: false },
    ]);
    expect(shown.filter((row) => rowHolds(row, "e1")).map((row) => row.id)).toEqual(["steps:e1"]);
  });

  it("keeps work the reader shut on one line in the detailed view", () => {
    const shown = viewRows(rows, "detailed", (id) => (id === "work:p1" ? false : undefined));
    expect(ids(shown).slice(0, 3)).toEqual(["p1", "work:p1", "a1"]);
    expect(shown[1]).toBe(rows[1]);
  });

  it("opens the steps the agent has written past in the turn it's on", () => {
    const live = conversationRows([prompt("p"), tool("e1", "edit"), tool("e2", "edit"), text("t"), tool("x", "run")], true);
    const shown = viewRows(live, "detailed", none);
    expect(ids(shown)).toEqual(["p", "steps:e1", "steps:e2", "t", "steps:x"]);
    expect(shown.some((row) => row.kind === "steps" && row.over)).toBe(false);
  });

  it("leaves a wordless thought with the step it led to", () => {
    const items = [prompt("p"), tool("t", "think", { verb: "Thought for 2s" }), tool("x", "run")];
    const shown = viewRows(conversationRows(items, true), "detailed", none);
    expect(ids(shown)).toEqual(["p", "steps:t"]);
    expect(rowHolds(shown[1], "x")).toBe(true);
  });
});

describe("where the reader is once the view changes", () => {
  const normal = rows;
  const focus = viewRows(rows, "focus", none);
  const detailed = viewRows(rows, "detailed", none);

  it("is the same row when it's still there", () => {
    expect(standIn("p2", normal, rows, focus)).toBe("p2");
    expect(standIn("work:p1", normal, rows, detailed)).toBe("work:p1");
  });

  it("is the line a step folded into, and the answer after work that's gone", () => {
    expect(standIn("steps:x1", detailed, rows, normal)).toBe("work:p1");
    expect(standIn("steps:x1", detailed, rows, focus)).toBe("a1");
    expect(standIn("work:p1", normal, rows, focus)).toBe("a1");
  });

  it("finds the row an entry is in, or the next one down", () => {
    expect(rowAt("e1", rows, normal)).toBe("work:p1");
    expect(rowAt("e1", rows, detailed)).toBe("steps:e1");
    expect(rowAt("x2", rows, focus)).toBe("a2");
    expect(rowAt("gone", rows, focus)).toBeUndefined();
  });
});
