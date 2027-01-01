import { describe, expect, it } from "vitest";
import { pauseOf, pauseTooltip, shellsLabel, shellsMore, wakesLabel } from "./agentPause";
import { STATUS_DONE, STATUS_RUNNING, type StatusEntry } from "./types";

const entry = (over: Partial<StatusEntry> = {}): StatusEntry => ({
  key: "claude_code_a",
  value: STATUS_RUNNING,
  priority: 0,
  timestamp: 1_000,
  paneID: "%1",
  ...over,
});

describe("pauseOf", () => {
  it("reads a running turn that names the shells it waits on", () => {
    expect(pauseOf(entry({ pausedAt: 5_000, shells: ["Build"] }))).toEqual({ since: 5_000, shells: ["Build"], key: "claude_code_a" });
  });

  it("is nothing for a turn that is working, or one that ended", () => {
    expect(pauseOf(entry())).toBeUndefined();
    expect(pauseOf(entry({ pausedAt: 5_000 }))).toBeUndefined();
    expect(pauseOf(entry({ pausedAt: 5_000, shells: [] }))).toBeUndefined();
    expect(pauseOf(entry({ value: STATUS_DONE, pausedAt: 5_000, shells: ["Build"] }))).toBeUndefined();
  });
});

describe("shellsLabel", () => {
  it("counts the shells in Claude's own words", () => {
    expect(shellsLabel({ since: 0, shells: ["a"], key: "claude_code_a" })).toBe("1 shell");
    expect(shellsLabel({ since: 0, shells: ["a", "b", "c"], key: "claude_code_a" })).toBe("3 shells");
  });
});

describe("what a paused chat says", () => {
  it("counts the shells beside the one it names, and says the agent goes on by itself", () => {
    const one = { since: 0, shells: ["a"], key: "k" };
    const three = { since: 0, shells: ["a", "b", "c"], key: "k" };
    expect([shellsMore(one), wakesLabel(one)]).toEqual([undefined, "goes on by itself when it ends"]);
    expect([shellsMore(three), wakesLabel(three)]).toEqual(["and 2 more", "goes on by itself when one ends"]);
  });
});

describe("pauseTooltip", () => {
  it("leaves the turn's length out when its start was never seen", () => {
    const text = pauseTooltip({ since: 9_000, shells: ["Build"], key: "claude_code_s1" }, null, "Claude Code in api", "Claude Code");
    expect(text.split("\n")[0]).toBe("Paused — Claude Code in api");
  });
});
