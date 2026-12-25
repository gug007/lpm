import { describe, expect, it } from "vitest";
import type { ScheduledPrompt } from "../store/sendLater";
import { inSendOrder, moved, queuedIn, reordered } from "./queue";

const prompt = (id: string, extra: Partial<ScheduledPrompt> = {}): ScheduledPrompt => ({
  id,
  projectName: "app",
  historyKey: "tab",
  terminalLabel: "Claude",
  agent: "claude",
  text: id,
  images: {},
  dueAt: 0,
  createdAt: 0,
  state: "due",
  kind: "done",
  force: false,
  ...extra,
});

describe("queuedIn", () => {
  it("is the tab's prompts waiting for its agent, oldest first", () => {
    const items = [
      prompt("b", { createdAt: 2 }),
      prompt("a", { createdAt: 1 }),
      prompt("other tab", { historyKey: "x" }),
      prompt("at a time", { kind: "time" }),
      prompt("missed", { state: "missed" }),
      prompt("after another tab", { after: { projectName: "app", historyKey: "y", label: "Codex" } }),
    ];
    expect(queuedIn(items, "tab").map((item) => item.id)).toEqual(["a", "b"]);
  });
});

describe("a queue in another order", () => {
  const queue = [prompt("a", { createdAt: 10 }), prompt("b", { createdAt: 20 }), prompt("c", { createdAt: 20 })];

  it("hands out the same places, one each, by the new order", () => {
    expect([...reordered(queue, ["c", "a", "b"])]).toEqual([["c", 10], ["a", 20], ["b", 21]]);
  });

  it("keeps what the order leaves out, at the end", () => {
    expect([...reordered(queue, ["b"]).keys()]).toEqual(["b", "a", "c"]);
  });

  it("goes out as shown, with prompts set for a time where they came due", () => {
    const items = [prompt("b", { createdAt: 20, dueAt: 1 }), prompt("a", { createdAt: 10, dueAt: 5 }), prompt("timed", { kind: "time", dueAt: 15 })];
    expect(inSendOrder(items).map((item) => item.id)).toEqual(["a", "timed", "b"]);
  });

  it("moves one row to another's place", () => {
    expect(moved(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
    expect(moved(["a", "b", "c"], 0, 1)).toEqual(["b", "a", "c"]);
  });
});
