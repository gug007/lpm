import { describe, expect, it } from "vitest";
import {
  AFTER_START_MS,
  SENT_SETTLE_MS,
  SETTLED_QUIET_MS,
  STALE_WORKING_MS,
  afterAllReadiness, afterReadiness,
  foregroundKind,
  readiness,
  type ReadinessInput,
} from "./readiness";

const NOW = 1_000_000;
const base: ReadinessInput = {
  now: NOW,
  force: false,
  forAgent: true,
  foreground: "program",
  agent: undefined,
  quietMs: 60_000,
  switchingModel: false,
  panelOpen: false,
  lastSentAt: null,
  stoppedOnProblem: false,
  paused: false,
};

describe("readiness", () => {
  it("sends when the agent is up and done, errored or silent", () => {
    expect(readiness({ ...base, agent: "done" }).ready).toBe(true);
    expect(readiness({ ...base, agent: "error" }).ready).toBe(true);
    expect(readiness(base).ready).toBe(true);
    expect(readiness({ ...base, foreground: "unknown" }).ready).toBe(true);
  });

  it("holds a queue the user stopped until Send now", () => {
    expect(readiness({ ...base, agent: "done", paused: true })).toMatchObject({ ready: false, hold: "stopped" });
    expect(readiness({ ...base, agent: "done", paused: true, force: true }).ready).toBe(true);
  });

  it("never types an agent's prompt into a bare shell, not even for Send now", () => {
    expect(readiness({ ...base, foreground: "shell" })).toMatchObject({ ready: false, hold: "starting" });
    expect(readiness({ ...base, foreground: "shell", force: true })).toMatchObject({ ready: false, hold: "starting" });
  });

  it("never types into a panel the agent has open, not even for Send now", () => {
    const panelOpen = { ...base, agent: "done" as const, panelOpen: true };
    expect(readiness(panelOpen)).toMatchObject({ ready: false, hold: "panel" });
    expect(readiness({ ...panelOpen, agent: "working", force: true })).toMatchObject({ ready: false, hold: "panel" });
    expect(readiness({ ...panelOpen, agent: "working", quietMs: 0 })).toMatchObject({ ready: false, hold: "busy" });
  });

  it("waits for a starting agent to settle before typing", () => {
    const held = readiness({ ...base, quietMs: 500, force: true });
    expect(held).toEqual({ ready: false, hold: "settling", retryAt: NOW + SETTLED_QUIET_MS - 500 });
  });

  it("waits while the agent works or asks a question", () => {
    expect(readiness({ ...base, agent: "working", quietMs: 1000 })).toMatchObject({ ready: false, hold: "busy" });
    expect(readiness({ ...base, agent: "needs-you" })).toEqual({ ready: false, hold: "asking", retryAt: null });
  });

  it("never answers a question for you, even with Send now", () => {
    expect(readiness({ ...base, agent: "needs-you", force: true })).toMatchObject({ ready: false, hold: "asking" });
  });

  it("stops waiting on an agent that says it's working but has gone quiet", () => {
    expect(readiness({ ...base, agent: "working", quietMs: STALE_WORKING_MS }).ready).toBe(true);
    const held = readiness({ ...base, agent: "working", quietMs: STALE_WORKING_MS - 5000 });
    expect(held).toEqual({ ready: false, hold: "busy", retryAt: NOW + 5000 });
  });

  it("leaves a terminal alone right after it took a prompt", () => {
    const held = readiness({ ...base, agent: "done", lastSentAt: NOW - 1000 });
    expect(held).toEqual({ ready: false, hold: "busy", retryAt: NOW - 1000 + SENT_SETTLE_MS });
    expect(readiness({ ...base, lastSentAt: NOW - SENT_SETTLE_MS }).ready).toBe(true);
  });

  it("lets Send now skip the wait for a working agent, but never into a model picker", () => {
    expect(readiness({ ...base, force: true, agent: "working", quietMs: 0 }).ready).toBe(true);
    expect(readiness({ ...base, force: true, switchingModel: true }).ready).toBe(false);
  });

  it("types a shell command only at the shell's prompt, unless sent now", () => {
    const shell = { ...base, forAgent: false };
    expect(readiness({ ...shell, foreground: "shell", quietMs: 0 }).ready).toBe(true);
    expect(readiness({ ...shell, foreground: "program" })).toMatchObject({ ready: false, hold: "busy" });
    expect(readiness({ ...shell, foreground: "program", force: true }).ready).toBe(true);
  });

  it("pauses a queued prompt after a problem until it's sent anyway", () => {
    const stopped = { ...base, agent: "error" as const, stoppedOnProblem: true };
    expect(readiness(stopped)).toEqual({ ready: false, hold: "problem", retryAt: null });
    expect(readiness({ ...stopped, force: true }).ready).toBe(true);
  });
});

describe("foregroundKind", () => {
  it("tells a shell at its prompt from a program", () => {
    expect(foregroundKind("zsh")).toBe("shell");
    expect(foregroundKind("-zsh")).toBe("shell");
    expect(foregroundKind("claude")).toBe("program");
    expect(foregroundKind("node")).toBe("program");
    expect(foregroundKind("")).toBe("unknown");
    expect(foregroundKind(null)).toBe("unknown");
  });
});

describe("afterReadiness", () => {
  const queued = { now: NOW, createdAt: NOW - 1_000, open: true, agent: null, sawBusy: false, stoppedOnProblem: false };

  it("waits while the other agent works or asks", () => {
    expect(afterReadiness({ ...queued, agent: { state: "working", since: NOW - 5_000 } })).toMatchObject({ hold: "after" });
    expect(afterReadiness({ ...queued, agent: { state: "needs-you", since: NOW } })).toMatchObject({ hold: "after" });
  });

  it("goes once the turn it waited for has ended", () => {
    expect(afterReadiness({ ...queued, agent: { state: "done", since: NOW - 5_000, until: NOW } })).toEqual({ ready: true });
    expect(afterReadiness({ ...queued, sawBusy: true })).toEqual({ ready: true });
  });

  it("doesn't take a turn that ended before it was queued for the one it waits on", () => {
    const old = { state: "done" as const, since: NOW - 9_000, until: NOW - 5_000 };
    expect(afterReadiness({ ...queued, agent: old })).toEqual({ ready: false, hold: "after", retryAt: queued.createdAt + AFTER_START_MS });
    expect(afterReadiness({ ...queued, agent: old, now: queued.createdAt + AFTER_START_MS })).toEqual({ ready: true });
  });

  it("holds after a problem in that turn, and when the tab is gone", () => {
    expect(afterReadiness({ ...queued, stoppedOnProblem: true, agent: { state: "error", since: NOW } })).toMatchObject({ hold: "problem" });
    expect(afterReadiness({ ...queued, stoppedOnProblem: true, sawBusy: true })).toMatchObject({ hold: "problem" });
    expect(afterReadiness({ ...queued, open: false })).toMatchObject({ hold: "gone" });
  });
});

describe("afterAllReadiness", () => {
  const tab = (label: string) => ({ projectName: "lpm", historyKey: label, label });
  const working = { ready: false, hold: "after", retryAt: null } as const;
  const starting = { ready: false, hold: "after", retryAt: NOW + 5_000 } as const;
  const closed = { ready: false, hold: "gone", retryAt: null } as const;
  const done = { ready: true } as const;

  it("is ready once every tab is", () => {
    const waits = [{ tab: tab("a"), readiness: done }, { tab: tab("b"), readiness: done }];
    expect(afterAllReadiness(waits)).toEqual({ ready: true });
  });

  it("says which it still waits for, those at work before one that was closed", () => {
    const waits = [
      { tab: tab("a"), readiness: closed },
      { tab: tab("b"), readiness: done },
      { tab: tab("c"), readiness: starting },
      { tab: tab("d"), readiness: working },
    ];
    expect(afterAllReadiness(waits)).toEqual({
      ready: false,
      hold: "after",
      left: [tab("c"), tab("a"), tab("d")],
      retryAt: NOW + 5_000,
    });
    expect(afterAllReadiness(waits.slice(0, 2))).toEqual({ ready: false, hold: "gone", left: [tab("a")], retryAt: null });
  });
});
