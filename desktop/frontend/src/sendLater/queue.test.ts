import { describe, expect, it } from "vitest";
import type { ScheduledPrompt } from "../store/sendLater";
import { queuedIn } from "./queue";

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
