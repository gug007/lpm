import { describe, expect, it } from "vitest";
import type { AgentState } from "../agentStatus";
import { createSentLog } from "./sentLog";

const states = (byTab: Record<string, AgentState>) => (_: string, historyKey: string) => byTab[historyKey];

describe("createSentLog", () => {
  it("remembers a prompt until its agent takes it up", () => {
    const log = createSentLog();
    expect(log.sentAt("tab")).toBeNull();
    log.sent("api", "tab", 100, "done");
    log.look(states({ tab: "done", other: "working" }));
    log.look(states({}));
    expect(log.sentAt("tab")).toBe(100);
    log.look(states({ tab: "working" }));
    expect(log.sentAt("tab")).toBeNull();
  });

  it("counts a question as taking it up", () => {
    const log = createSentLog();
    log.sent("api", "tab", 100, undefined);
    log.look(states({ tab: "needs-you" }));
    expect(log.sentAt("tab")).toBeNull();
  });

  it("doesn't take the turn a prompt was typed into for the prompt's own", () => {
    const log = createSentLog();
    log.sent("api", "tab", 100, "working");
    log.look(states({ tab: "working" }));
    expect(log.sentAt("tab")).toBe(100);
  });

  it("starts over with the next prompt", () => {
    const log = createSentLog();
    log.sent("api", "tab", 100, undefined);
    log.look(states({ tab: "working" }));
    log.sent("api", "tab", 200, "done");
    expect(log.sentAt("tab")).toBe(200);
  });
});
