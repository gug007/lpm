import { describe, expect, it } from "vitest";
import { makeTerminal } from "../../paneTree";
import { withAgentSession } from "./agentSessionTab";

const session = { provider: "claude", sessionId: "s-1" } as const;

describe("withAgentSession", () => {
  it("resumes with the options of the command that opened the tab", () => {
    const tab = makeTerminal("t", "claude", {
      launchedCli: "claude",
      launchedCmd: `RELEASE="Spring 2027" claude --permission-mode plan "outline it"`,
    });
    const resumeCmd = `RELEASE="Spring 2027" claude --resume s-1 --permission-mode plan`;
    expect(withAgentSession(tab, session).resumeCmd).toBe(resumeCmd);
    const next = { ...session, sessionId: "s-2" };
    expect(withAgentSession({ ...tab, resumeCmd }, next).resumeCmd).toBe(
      `RELEASE="Spring 2027" claude --resume s-2 --permission-mode plan`,
    );
  });

  it("resumes an agent typed into a plain shell by its session alone", () => {
    expect(withAgentSession(makeTerminal("t", "Terminal 1"), session).resumeCmd).toBe("claude --resume s-1");
  });
});
