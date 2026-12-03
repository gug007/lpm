import { describe, expect, it } from "vitest";
import { workingActivity } from "./activity";
import type { ConversationItem, ToolItem } from "./types";

const prompt: ConversationItem = { id: "p", kind: "prompt", text: "Fix the test" };
const tool = (id: string, extra: Partial<ToolItem>): ToolItem => ({
  id,
  kind: "tool",
  what: "run",
  verb: "Ran",
  state: "done",
  ...extra,
});

describe("workingActivity", () => {
  it("names the newest call still running", () => {
    const items = [
      prompt,
      tool("a", { what: "read", verb: "Read", subject: "a.ts", code: true }),
      tool("b", { verb: "Running", subject: "npm test", code: true, state: "running" }),
      { id: "t", kind: "text", text: "Running the tests." } as ConversationItem,
    ];
    expect(workingActivity(items)).toEqual({ verb: "Running", subject: "npm test", code: true });
  });

  it("is thinking while the newest entry is a thought", () => {
    const items = [prompt, tool("b", { verb: "Running", state: "running" }), tool("c", { what: "think", verb: "Thought" })];
    expect(workingActivity(items)).toEqual({ verb: "Thinking" });
  });

  it("says nothing when no call of this turn is running", () => {
    const earlier = tool("x", { verb: "Running", state: "running" });
    expect(workingActivity([earlier, prompt, tool("a", {})])).toBeNull();
    expect(workingActivity([])).toBeNull();
  });
});
