import { describe, expect, it } from "vitest";
import { emptyTokens } from "../components/stats/usageFold";
import { turnTokens, workingActivity } from "./activity";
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
    expect(workingActivity(items)).toEqual({ verb: "Running", subject: "npm test", code: true, command: true });
  });

  it("is thinking while the newest entry is a thought", () => {
    const items = [prompt, tool("b", { verb: "Running", state: "running" }), tool("c", { what: "think", verb: "Thought" })];
    expect(workingActivity(items)).toEqual({ verb: "Thinking" });
  });

  it("waits on the agents Claude sent off while they work", () => {
    const agent = (id: string, subject: string) =>
      tool(id, { what: "other", verb: "Running", subject, state: "running", agent: {} });
    expect(workingActivity([prompt, agent("a", "Find callers")])).toEqual({ verb: "Waiting", subject: "on Find callers" });
    expect(workingActivity([prompt, agent("a", "Find callers"), agent("b", "Check docs")])).toEqual({
      verb: "Waiting",
      subject: "on 2 agents",
    });
  });

  it("says nothing when no call of this turn is running", () => {
    const earlier = tool("x", { verb: "Running", state: "running" });
    expect(workingActivity([earlier, prompt, tool("a", {})])).toBeNull();
    expect(workingActivity([])).toBeNull();
  });
});

describe("turnTokens", () => {
  const usage = (outputTokens: number) => ({ ...emptyTokens(), outputTokens, totalTokens: outputTokens });
  it("counts what the live turn has written so far, from the entry that opened it", () => {
    const first: ConversationItem = { ...prompt, id: "p0", turn: { tokens: usage(900) } };
    const live: ConversationItem = { ...prompt, id: "p1", turn: { tokens: usage(7140) } };
    expect(turnTokens([first, tool("a", {}), live, tool("b", { state: "running" })])).toBe(7140);
    expect(turnTokens([first, tool("a", {}), prompt])).toBeUndefined();
    expect(turnTokens([tool("a", {})])).toBeUndefined();
  });
});
