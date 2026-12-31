import { describe, expect, it } from "vitest";
import type { TerminalInstance } from "./paneTree";
import type { PeerClient } from "./peer/usePeerState";
import {
  freshAgentCommand,
  handoffHome,
  handoffPhaseText,
  handoffSessionOf,
  handoffTargets,
  movedSessionPrompt,
} from "./sessionHandoff";

const peer = (over: Partial<PeerClient> = {}): PeerClient => ({
  slug: "abcd1234",
  alias: "Mac Studio",
  host: "studio.local",
  port: 8766,
  enabled: true,
  connected: true,
  supportsHandoff: true,
  supportsGitBring: true,
  ...over,
});

const local = { name: "saas-app", root: "/Users/me/saas-app", isRemote: false };
const remote = { name: "peer-abcd1234-saas-app", root: "/@peer-abcd1234/Users/studio/saas-app", isRemote: false };

describe("handoffTargets", () => {
  it("offers a paired computer that has the same project", () => {
    expect(handoffTargets(local, [local, remote], [peer()])).toEqual([
      { slug: "abcd1234", label: "Mac Studio", project: remote.name, root: "/Users/studio/saas-app" },
    ]);
  });

  it("says why a computer can't take the session", () => {
    const reasonFor = (p: PeerClient, projects = [local, remote]) =>
      handoffTargets(local, projects, [p])[0].reason;
    expect(reasonFor(peer({ connected: false }))).toBe("Offline");
    expect(reasonFor(peer({ supportsHandoff: false }))).toBe("Needs a newer lpm");
    expect(reasonFor(peer(), [local])).toBe("saas-app isn't there");
  });

  it("only offers to add the project to a computer that could take the session", () => {
    const addable = (p: PeerClient, byMemory = false) => handoffTargets(local, [local], [p], byMemory)[0].addable;
    expect(addable(peer())).toBe(true);
    expect(addable(peer({ connected: false }))).toBeUndefined();
    expect(addable(peer({ supportsHandoff: false }))).toBeUndefined();
    expect(addable(peer(), true)).toBeUndefined();
  });

  it("needs a computer that takes a conversation as memory for a Codex or OpenCode tab", () => {
    expect(handoffTargets(local, [local, remote], [peer()], true)[0].reason).toBe("Needs a newer lpm");
    expect(handoffTargets(local, [local, remote], [peer({ supportsHandoffMemory: true })], true)[0]).toEqual({
      slug: "abcd1234",
      label: "Mac Studio",
      project: remote.name,
      root: "/Users/studio/saas-app",
    });
    expect(handoffHome(remote, [local, remote], [peer()], true)?.reason).toBe("Needs a newer lpm");
  });

  it("offers nothing for a paired computer's own project, an SSH project or a turned-off pairing", () => {
    expect(handoffTargets(remote, [local, remote], [peer()])).toEqual([]);
    expect(handoffTargets({ ...local, isRemote: true }, [local, remote], [peer()])).toEqual([]);
    expect(handoffTargets(local, [local, remote], [peer({ enabled: false })])).toEqual([]);
  });

  it("does not match another computer's project of the same name", () => {
    const other = { ...remote, name: "peer-ffff0000-saas-app" };
    expect(handoffTargets(local, [local, other], [peer()])[0].reason).toBe("saas-app isn't there");
  });
});

describe("handoffHome", () => {
  it("takes a paired computer's session into the project of the same name here", () => {
    expect(handoffHome(remote, [local, remote], [peer()])).toMatchObject({
      slug: "abcd1234",
      project: "saas-app",
      root: "/Users/studio/saas-app",
    });
  });

  it("says when the project isn't here, and offers nothing for a local project", () => {
    expect(handoffHome(remote, [remote], [peer()])?.reason).toMatch(/^saas-app isn't on this /);
    expect(handoffHome(local, [local, remote], [peer()])).toBeNull();
  });
});

describe("handoffSessionOf", () => {
  const tab = (over: Partial<TerminalInstance>): TerminalInstance =>
    ({ id: "t1", label: "Claude", ...over }) as TerminalInstance;

  it("is the Claude conversation the tab resumes, carried as it is", () => {
    expect(handoffSessionOf(tab({ resumeCmd: "claude --resume 1b2c-3d" }))).toEqual({
      provider: "claude",
      sessionId: "1b2c-3d",
      byMemory: false,
    });
  });

  it("is a Codex or OpenCode conversation, carried as its memory", () => {
    expect(handoffSessionOf(tab({ label: "Codex", resumeCmd: "codex resume 1b2c-3d" }))).toEqual({
      provider: "codex",
      sessionId: "1b2c-3d",
      byMemory: true,
    });
    expect(
      handoffSessionOf(tab({ label: "OpenCode", agentSession: { provider: "opencode", sessionId: "ses_9f" } })),
    ).toEqual({ provider: "opencode", sessionId: "ses_9f", byMemory: true });
  });

  it("is absent for a shell and a Claude tab with nothing to resume", () => {
    expect(handoffSessionOf(tab({}))).toBeNull();
    expect(handoffSessionOf(tab({ startCmd: "claude" }))).toBeNull();
  });
});

describe("a conversation moved as memory", () => {
  const codex = { provider: "codex" as const, sessionId: "1b2c-3d", byMemory: true };
  const tab = (over: Partial<TerminalInstance>): TerminalInstance =>
    ({ id: "t1", label: "Codex", ...over }) as TerminalInstance;

  it("starts the agent anew with the tab's own launch command", () => {
    expect(freshAgentCommand(tab({ startCmd: "codex --model gpt-6" }), codex)).toBe("codex --model gpt-6");
  });

  it("starts the bare agent where the tab resumed that conversation or has no command", () => {
    expect(freshAgentCommand(tab({ startCmd: "codex resume 1b2c-3d" }), codex)).toBe("codex");
    expect(freshAgentCommand(tab({}), codex)).toBe("codex");
  });

  it("asks the agent there to continue from the memory it landed as", () => {
    const prompt = movedSessionPrompt("codex", { name: "csv-export", path: "/m/csv-export.md" });
    expect(prompt.startsWith("$lpm-memory csv-export This work moved here from another ")).toBe(true);
    expect(prompt).toContain("/m/csv-export.md");
  });
});

describe("handoffPhaseText", () => {
  it("shows how far a transfer is", () => {
    expect(handoffPhaseText("sending", 512, 2048)).toBe("Sending 25%");
    expect(handoffPhaseText("sending", 0, 0)).toBe("Sending");
    expect(handoffPhaseText("landing", 0, 0)).toBe("Putting the work in place");
  });
});
