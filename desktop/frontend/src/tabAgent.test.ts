import { describe, expect, it } from "vitest";
import { makeTerminal } from "./paneTree";
import { tabAgent } from "./tabAgent";

const session = { provider: "claude" as const, sessionId: "0b5f2a4e-7c1d-4f3a-9e2b-1a2b3c4d5e6f" };

describe("the agent a tab runs", () => {
  it("is the one it was started with", () => {
    expect(tabAgent(makeTerminal("t1", "Claude", { startCmd: "claude --model opus" }))).toBe("claude");
    expect(tabAgent(makeTerminal("t2", "Codex", { startCmd: "FOO=bar codex" }))).toBe("codex");
  });

  it("is the one a shell started, once it says which conversation it runs", () => {
    const typed = makeTerminal("t3", "claude", { agentSession: session });
    expect(tabAgent(typed)).toBe("claude");
    const resumed = makeTerminal("t4", "claude", { resumeCmd: `claude --resume ${session.sessionId}` });
    expect(tabAgent(resumed)).toBe("claude");
  });

  it("is the one its opening command launched, which has yet to say or never does", () => {
    expect(tabAgent(makeTerminal("t8", "gemini", { launchedCli: "gemini" }))).toBe("gemini");
    expect(tabAgent(makeTerminal("t9", "claude", { launchedCli: "claude", agentSession: session, agentEnded: true }))).toBeNull();
  });

  it("is none for a shell, or once that agent exits back to it", () => {
    expect(tabAgent(makeTerminal("t5", "Terminal 1"))).toBeNull();
    expect(tabAgent(makeTerminal("t6", "npm run dev", { startCmd: "npm run dev" }))).toBeNull();
    expect(tabAgent(makeTerminal("t7", "claude", { agentSession: session, agentEnded: true }))).toBeNull();
  });

  it("is what a paired computer says for its tabs, whatever conversation they hold", () => {
    const id = "peer-aaaaaaaa-lpm-1";
    expect(tabAgent(makeTerminal(id, "Review", { hostCli: "codex" }))).toBe("codex");
    expect(tabAgent(makeTerminal(id, "claude", { agentSession: session }))).toBeNull();
    expect(tabAgent(makeTerminal(id, "Claude", { startCmd: "claude" }))).toBe("claude");
  });
});
