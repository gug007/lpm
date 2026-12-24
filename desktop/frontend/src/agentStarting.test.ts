import { describe, expect, it, vi } from "vitest";
import { agentStarted, agentStarting, noteAgentStarting, noteAgentTyped, notePastesMarked } from "./agentStarting";
import { applyTerminalCommandEvent } from "./store/terminalCommands";

describe("agentStarting", () => {
  it("waits for the agent, not for the shell's own prompt", async () => {
    applyTerminalCommandEvent({ id: "a", at: 1 });
    noteAgentStarting("a", "claude");
    notePastesMarked("a");
    noteAgentTyped("a");
    notePastesMarked("a");
    expect(agentStarting("a")).toBe(true);

    applyTerminalCommandEvent({ id: "a", command: "claude", at: 2 });
    notePastesMarked("a");
    expect(agentStarting("a")).toBe(false);
    expect(await agentStarted("a")).toBe(true);
  });

  it("leaves other commands alone", () => {
    noteAgentStarting("b", "npm run dev");
    expect(agentStarting("b")).toBe(false);
  });

  it("stops waiting for an agent that never says it's up", async () => {
    vi.useFakeTimers();
    noteAgentStarting("c", "opencode");
    const started = agentStarted("c");
    vi.advanceTimersByTime(60_000);
    vi.useRealTimers();
    expect(agentStarting("c")).toBe(false);
    expect(await started).toBe(true);
  });
});
