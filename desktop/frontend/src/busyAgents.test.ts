import { describe, expect, it } from "vitest";
import { agentsWorking, busyAgentNames } from "./busyAgents";
import type { StatusEntry } from "./types";

const entry = (key: string, value: string, more: Partial<StatusEntry> = {}) =>
  ({ key, value, ...more }) as StatusEntry;

describe("the agents a branch switch would disturb", () => {
  it("are the ones working or stopped on a question, each named once", () => {
    expect(
      busyAgentNames([
        entry("claude_code_1", "Running"),
        entry("claude_code_2", "Waiting"),
        entry("codex_1", "Running"),
        entry("gemini_1", "Done"),
      ]),
    ).toEqual(["Claude", "Codex"]);
  });

  it("leave out one that is idle, done or paused beside its shells", () => {
    expect(busyAgentNames(undefined)).toEqual([]);
    expect(
      busyAgentNames([
        entry("claude_code_1", "Done"),
        entry("codex_1", "Idle"),
        entry("claude_code_2", "Running", { pausedAt: 1, shells: ["npm run dev"] }),
      ]),
    ).toEqual([]);
  });

  it("reads as a sentence", () => {
    expect(agentsWorking(["Claude"])).toBe("Claude is working");
    expect(agentsWorking(["Claude", "Codex"])).toBe("Claude and Codex are working");
  });
});
