import { describe, expect, it } from "vitest";
import { conversationRows, rowHolds, sameRow, type ConversationRow } from "./rows";
import type { ConversationItem, ToolItem } from "./types";

const prompt = (id: string): ConversationItem => ({ id, kind: "prompt", text: id });
const text = (id: string): ConversationItem => ({ id, kind: "text", text: id });
const tool = (id: string, what: ToolItem["what"], extra: Partial<ToolItem> = {}): ToolItem => ({
  id, kind: "tool", what, verb: "Ran", state: "done", ...extra,
});
const edit = (id: string) => tool(id, "edit", { path: `${id}.ts` });

const live = (items: ConversationItem[], splitAt?: string) => conversationRows(items, true, { splitAt });
const over = (rows: ConversationRow[]) => rows.filter((row) => row.kind === "steps" && row.over).map((row) => row.id);

describe("steps the agent has written past", () => {
  it("fold in the turn it's on, the steps after its newest words staying open", () => {
    const items = [
      prompt("p"), text("t1"), edit("e1"), edit("e2"), tool("x1", "run"),
      text("t2"), edit("e3"), edit("e4"),
      text("t3"), tool("r1", "read"), edit("e5"),
    ];
    const rows = live(items);
    expect(rows.map((row) => row.id)).toEqual(["p", "t1", "steps:e1", "t2", "steps:e3", "t3", "steps:r1"]);
    expect(over(rows)).toEqual(["steps:e1", "steps:e3"]);
    expect(rowHolds(rows[2], "e2")).toBe(true);
    expect(over(live(items.slice(0, 5)))).toEqual([]);
  });

  it("keep their row, which draws again only as they fold", () => {
    const items = [prompt("p"), edit("e1"), edit("e2")];
    const before = live(items)[1];
    const after = live([...items, text("t")])[1];
    expect(after.id).toBe(before.id);
    expect(sameRow(before, after)).toBe(false);
    expect(sameRow(after, live([...items, text("t"), edit("e3")])[1])).toBe(true);
  });

  it("stay when they're one line already, a thought's aside", () => {
    expect(over(live([prompt("p"), tool("x", "run"), text("t")]))).toEqual([]);
    expect(over(live([prompt("p"), tool("r1", "read"), tool("r2", "read"), text("t")]))).toEqual([]);
    expect(over(live([prompt("p"), tool("k", "think"), tool("x", "run"), text("t")]))).toEqual([]);
  });

  it("stay while one still runs", () => {
    expect(over(live([prompt("p"), edit("e1"), tool("x", "run", { state: "running" }), text("t")]))).toEqual([]);
  });

  it("stay when the failures under the line would make it no shorter", () => {
    const failed = (id: string) => tool(id, "edit", { path: id, state: "failed" });
    expect(over(live([prompt("p"), edit("e1"), failed("f1"), text("t")]))).toEqual([]);
    expect(over(live([prompt("p"), edit("e1"), edit("e2"), failed("f1"), text("t")]))).toEqual(["steps:e1"]);
    const retried = [prompt("p"), failed("f1"), tool("f2", "edit", { subject: undefined, path: "f1" }), text("t")];
    expect(over(live(retried))).toEqual(["steps:f1"]);
  });

  it("leave subagents and plans where they are", () => {
    const items = [
      prompt("p"), edit("e1"), edit("e2"),
      tool("a", "other", { agent: { kind: "Explore" } }),
      tool("d", "other", { plan: "# Plan" }),
      text("t"),
    ];
    const rows = live(items);
    expect(rows.map((row) => row.kind)).toEqual(["item", "steps", "agent", "proposal", "item"]);
    expect(over(rows)).toEqual(["steps:e1"]);
  });

  it("break where the reader's new entries start, each part by its own length", () => {
    const items = [prompt("p"), edit("e1"), edit("e2"), edit("e3"), text("t")];
    expect(over(live(items, "e3"))).toEqual(["steps:e1"]);
  });

  it("go behind the turn's one line when it ends, and stay folded in one whose prompt isn't loaded", () => {
    const items = [prompt("p"), edit("e1"), edit("e2"), text("t1"), edit("e3"), text("t2")];
    expect(conversationRows(items, false).map((row) => row.id)).toEqual(["p", "work:p", "t2"]);
    const inner = conversationRows(items, false)[1];
    expect(inner.kind === "work" && over(inner.work.rows)).toEqual([]);
    expect(over(conversationRows(items.slice(1), true))).toEqual(["steps:e1"]);
    expect(over(conversationRows(items.slice(1), false))).toEqual(["steps:e1"]);
  });
});
