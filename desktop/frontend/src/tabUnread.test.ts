import { describe, expect, it } from "vitest";
import { derivePaneStatus } from "./hooks/usePaneStatus";
import type { TerminalInstance } from "./paneTree";
import { unreadAgentOf } from "./tabUnread";

const tab = (over: Partial<TerminalInstance>): TerminalInstance =>
  ({ id: "t1", label: "Claude", ...over }) as TerminalInstance;

const status = (value: string) =>
  derivePaneStatus([{ key: "claude_code_s1", value, priority: 0, timestamp: 1, paneID: "t1" }], 2);

describe("unreadAgentOf", () => {
  it("is the conversation the tab resumes", () => {
    expect(unreadAgentOf(tab({ resumeCmd: "claude --resume 1b2c-3d" }), undefined)).toEqual({
      provider: "claude",
      sessionId: "1b2c-3d",
    });
  });

  it("is the agent the tab started when it names no conversation", () => {
    expect(unreadAgentOf(tab({ startCmd: "gemini" }), derivePaneStatus([], 0))).toEqual({
      provider: "gemini",
      sessionId: "",
    });
  });

  it("is absent on a shell", () => {
    expect(unreadAgentOf(tab({ startCmd: "npm run dev" }), undefined)).toBeNull();
  });

  it("is absent while the tab shows a status", () => {
    const claude = tab({ resumeCmd: "claude --resume s1" });
    for (const value of ["Running", "Done", "Waiting", "Error"]) {
      expect(unreadAgentOf(claude, status(value))).toBeNull();
    }
  });
});
