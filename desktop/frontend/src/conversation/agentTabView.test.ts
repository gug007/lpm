import { describe, expect, it } from "vitest";
import type { TerminalInstance } from "../paneTree";
import { tabChatOf } from "./agentTabView";

const tab = (over: Partial<TerminalInstance>): TerminalInstance => ({ id: "t1", label: "Claude", ...over });

describe("tabChatOf", () => {
  it("is the conversation the tab runs, from its live session or its resume command", () => {
    expect(tabChatOf(tab({ agentSession: { provider: "codex", sessionId: "c1" } }), "app", true)).toEqual({
      provider: "codex",
      sessionId: "c1",
    });
    expect(tabChatOf(tab({ resumeCmd: "claude --resume s1" }), "app", true)).toEqual({
      provider: "claude",
      sessionId: "s1",
    });
  });

  it("names what a fork that saved nothing yet branched from", () => {
    const fork = tab({
      startCmd: "claude --resume src --fork-session --session-id f1",
      agentSession: { provider: "claude", sessionId: "f1" },
    });
    expect(tabChatOf(fork, "app", true)).toEqual({ provider: "claude", sessionId: "f1", forkedFrom: "src" });
  });

  it("is null for a shell, a tab of another kind, or a conversation that can't be read from here", () => {
    expect(tabChatOf(tab({ startCmd: "npm run dev" }), "app", true)).toBeNull();
    expect(tabChatOf(tab({ kind: "browser", resumeCmd: "claude --resume s1" }), "app", true)).toBeNull();
    expect(tabChatOf(tab({ resumeCmd: "claude --resume s1" }), "app", false)).toBeNull();
    expect(tabChatOf(null, "app", true)).toBeNull();
  });
});
