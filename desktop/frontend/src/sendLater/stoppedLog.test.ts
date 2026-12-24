import { describe, expect, it } from "vitest";
import type { PaneAgentStatus } from "../hooks/usePaneStatus";
import { createStoppedLog } from "./stoppedLog";

const problem: PaneAgentStatus = { state: "error", since: 100 };

function stopped(...seen: (PaneAgentStatus | null | undefined)[]): boolean {
  const log = createStoppedLog();
  log.note("api", "tab", problem);
  for (const agent of seen) log.look(() => agent);
  return log.stoppedSince("tab", 50);
}

describe("createStoppedLog", () => {
  it("keeps a tab stopped once looking at it clears the problem", () => {
    expect(stopped(problem, null, null)).toBe(true);
    expect(stopped(undefined)).toBe(true);
  });

  it("lets it go once the agent is at work or asking again", () => {
    expect(stopped({ state: "working", since: null }, null)).toBe(false);
    expect(stopped({ state: "needs-you", since: 120 }, null)).toBe(false);
  });

  it("goes by a turn that ended well since, not by one from before", () => {
    expect(stopped({ state: "done", since: 40, until: 90 })).toBe(true);
    expect(stopped({ state: "done", since: 110, until: 200 })).toBe(false);
  });

  it("counts only for prompts queued before it, in that tab", () => {
    const log = createStoppedLog();
    log.note("api", "tab", problem);
    expect(log.stoppedSince("tab", 99)).toBe(true);
    expect(log.stoppedSince("tab", 100)).toBe(false);
    expect(log.stoppedSince("other", 0)).toBe(false);
  });

  it("notes nothing but a problem", () => {
    const log = createStoppedLog();
    log.note("api", "tab", null);
    log.note("api", "tab", { state: "done", since: 90, until: 100 });
    expect(log.stoppedSince("tab", 0)).toBe(false);
  });
});
