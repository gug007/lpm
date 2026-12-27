import { describe, expect, it } from "vitest";
import { makeTerminal, type TerminalInstance } from "./paneTree";
import { remoteTabOf, sameRemoteTabs } from "./remoteTabs";

const session = { provider: "claude" as const, sessionId: "0b5f2a4e-7c1d-4f3a-9e2b-1a2b3c4d5e6f" };
const reported = (t: TerminalInstance) => remoteTabOf(t, { localSessions: true, sessionsReachable: true });

describe("a tab as phones see it", () => {
  const opts = { startCmd: "claude", agentSession: session };

  it("says its agent quit, and still names it for its chat", () => {
    const running = reported(makeTerminal("t1", "Claude", opts));
    const quit = reported(makeTerminal("t1", "Claude", { ...opts, agentEnded: true }));
    expect([running.cli, running.agentEnded]).toEqual(["claude", false]);
    expect([quit.cli, quit.agentEnded]).toEqual(["claude", true]);
  });

  it("is sent again when its agent quits", () => {
    const running = reported(makeTerminal("t1", "Claude", opts));
    const quit = reported(makeTerminal("t1", "Claude", { ...opts, agentEnded: true }));
    expect(sameRemoteTabs([running], [running])).toBe(true);
    expect(sameRemoteTabs([running], [quit])).toBe(false);
  });

  it("names the action that opened it, for the phone's copies to run", () => {
    const review = reported(makeTerminal("t1", "Claude", { ...opts, actionName: "review" }));
    const plain = reported(makeTerminal("t1", "Claude", opts));
    expect([review.action, plain.action]).toEqual(["review", ""]);
    expect(sameRemoteTabs([review], [plain])).toBe(false);
  });

  it("is sent with its fork number, and again when that changes", () => {
    const tab = makeTerminal("t1", "Claude", opts);
    const seen = (fork?: number) => remoteTabOf(tab, { localSessions: true, sessionsReachable: true, fork });
    expect([seen().fork, seen(2).fork]).toEqual([null, 2]);
    expect(sameRemoteTabs([seen(1)], [seen(2)])).toBe(false);
  });
});
