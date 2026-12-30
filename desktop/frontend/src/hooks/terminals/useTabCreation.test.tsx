// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const bridge = vi.hoisted(() => ({
  ClaudeSessionChoices: vi.fn(async (): Promise<unknown> => null),
  CopyClaudeSessionForFork: vi.fn(),
  StartTerminal: vi.fn(),
  StartTerminalForConfig: vi.fn(),
  StartTerminalForRestore: vi.fn(),
  StartTerminalWithCwdEnv: vi.fn(),
  StopTerminal: vi.fn(async () => {}),
}));
vi.mock("../../../bridge/commands", () => bridge);
vi.mock("../../../bridge/runtime", () => ({ BrowserOpenURL: vi.fn() }));
vi.mock("../../mirror", () => ({ IS_MIRROR_WINDOW: false }));
vi.mock("../../components/InteractivePane", () => ({ isInteractivePaneSessionDead: () => false }));
vi.mock("../../terminal-io", () => ({ sendTerminalInput: vi.fn(), shellQuote: (s: string) => s }));
vi.mock("../../diagnostics", () => ({ logDiagnostic: vi.fn() }));
vi.mock("../../notifications/toast", () => ({ toast: { error: vi.fn(), info: vi.fn() } }));
const app = vi.hoisted(() => ({ bulkDuplicate: vi.fn(async () => {}) }));
vi.mock("../../store/app", () => ({ useAppStore: { getState: () => app } }));
const commands = vi.hoisted(() => ({ byId: {} as Record<string, { running: boolean }> }));
vi.mock("../../store/terminalCommands", () => ({
  useTerminalCommands: { getState: () => commands },
}));
vi.mock("../../peer/openedByOtherMac", () => ({ noteOpenedByOtherMac: vi.fn() }));
vi.mock("../../terminals", () => ({
  getProjectTerminals: () => ({}),
  removeHistoryEntry: vi.fn(),
  saveProjectTerminals: vi.fn(),
  updateProjectTerminalsCache: vi.fn(),
}));

import { BrowserOpenURL } from "../../../bridge/runtime";
import { forkedSessionOf } from "../../forkSession";
import { toast } from "../../notifications/toast";
import { collectTerminals, makePaneLeaf, makeTerminal, terminalDisplayLabel, type PaneLeaf } from "../../paneTree";
import { tabAgent } from "../../tabAgent";
import { loadComposerDraft } from "../../store/composerDrafts";
import { sendTerminalInput } from "../../terminal-io";
import { useTabCreation } from "./useTabCreation";
import { useTreeCore } from "./useTreeCore";

let root: Root;
let core: ReturnType<typeof useTreeCore>;
let tabs: ReturnType<typeof useTabCreation>;
const scheduleCmdInject = vi.fn();
const scheduleTypedInject = vi.fn();
const onCountRef = { current: undefined };
const restoreSettled = { current: Promise.resolve() };

function Harness() {
  core = useTreeCore({ projectName: "web", onCountRef });
  tabs = useTabCreation({
    projectName: "web",
    treeRef: core.treeRef,
    focusedRef: core.focusedRef,
    restoreSettled,
    applyTree: core.applyTree,
    forward: vi.fn(),
    scheduleCmdInject,
    scheduleSeedInject: vi.fn(),
    scheduleTypedInject,
  });
  return null;
}

// act holds React's render until it ends, so every launch here lands before one.
async function launchTogether(...ids: string[]) {
  for (const id of ids) {
    bridge.StartTerminalForConfig.mockResolvedValueOnce({
      id,
      startCmd: "claude",
      resumeCmd: "claude --resume",
    });
  }
  await act(async () => {
    await Promise.all(
      ids.map(() => tabs.createTerminalWithCmd("Claude", "claude", { configName: "claude" })),
    );
  });
}

const tabStrip = () =>
  core.tree ? collectTerminals(core.tree).map((t) => [t.id, t.label]) : [];

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  bridge.StartTerminalForConfig.mockReset();
  bridge.StartTerminal.mockReset();
  vi.mocked(toast.error).mockClear();
  scheduleCmdInject.mockClear();
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
});

afterEach(() => {
  act(() => root.unmount());
});

describe("a session's own account", () => {
  const start = (opts: Parameters<typeof tabs.createTerminalWithCmd>[2], cmd = "claude") =>
    act(async () => void (await tabs.createTerminalWithCmd("Agent", cmd, opts)));

  it("goes to whichever command starts the terminal", async () => {
    bridge.StartTerminal.mockResolvedValue("t1");
    bridge.StartTerminalWithCwdEnv.mockResolvedValue("t2");
    bridge.StartTerminalForConfig.mockResolvedValue({ id: "t3", startCmd: "claude", resumeCmd: "" });
    await start({ account: { tool: "claude", id: "work" } });
    expect(bridge.StartTerminal.mock.calls[0][4]).toBe("work");
    expect(bridge.StartTerminal.mock.calls[0][6]).toBeUndefined();
    await start({ account: { tool: "codex", id: "studio" } }, "codex");
    expect(bridge.StartTerminal.mock.calls[1][4]).toBeUndefined();
    expect(bridge.StartTerminal.mock.calls[1][6]).toBe("studio");
    await start({ cwd: "api", account: { tool: "claude", id: "work" } });
    expect(bridge.StartTerminalWithCwdEnv.mock.calls[0].slice(9)).toEqual(["work", undefined]);
    await start({ configName: "claude", account: { tool: "claude", id: "work" } });
    expect(bridge.StartTerminalForConfig.mock.calls[0].slice(4)).toEqual(["work", undefined]);
  });

  it("opens a new tab where the action would reuse one", async () => {
    bridge.StartTerminalForConfig.mockResolvedValueOnce({ id: "a", startCmd: "claude", resumeCmd: "" });
    bridge.StartTerminalForConfig.mockResolvedValueOnce({ id: "b", startCmd: "claude", resumeCmd: "" });
    const claude = { configName: "claude", actionName: "claude", reuse: true };
    await start(claude);
    await start(claude);
    expect(bridge.StartTerminalForConfig).toHaveBeenCalledTimes(1);
    await start({ ...claude, account: { tool: "claude", id: "work" } });
    expect(tabStrip().map(([id]) => id)).toEqual(["a", "b"]);
  });
});

describe("useTabCreation", () => {
  it("keeps every tab when several launches finish before a render", async () => {
    act(() => core.applyTree(makePaneLeaf("p1", [makeTerminal("pty-1", "Claude")]), "p1"));

    await launchTogether("pty-2", "pty-3");

    expect(tabStrip()).toEqual([
      ["pty-1", "Claude"],
      ["pty-2", "Claude 2"],
      ["pty-3", "Claude 3"],
    ]);
    expect(scheduleCmdInject.mock.calls.map(([id]) => id)).toEqual(["pty-2", "pty-3"]);
  });

  it("sends the command to a reused tab, and says when it was busy and got the prompt alone", async () => {
    act(() => core.applyTree(makePaneLeaf("p1", [makeTerminal("pty-1", "Claude", { actionName: "claude" })]), "p1"));
    const again = () =>
      act(() =>
        tabs.createTerminalWithCmd("Claude", "claude", {
          actionName: "claude",
          reuse: true,
          launchModel: { model: "opus", effort: "" },
        }),
      );
    vi.mocked(sendTerminalInput).mockClear();

    expect(await again()).toEqual({ id: "pty-1", reused: true, busy: false });
    expect(vi.mocked(sendTerminalInput).mock.calls).toEqual([["pty-1", "claude --model opus\n"]]);

    commands.byId = { "pty-1": { running: true } };
    expect(await again()).toEqual({ id: "pty-1", reused: true, busy: true });
    commands.byId = {};
    expect(sendTerminalInput).toHaveBeenCalledTimes(1);
  });

  it("gives every fork its own session, a fork of a fork included", async () => {
    act(() =>
      core.applyTree(
        makePaneLeaf("p1", [
          makeTerminal("pty-1", "Claude", {
            actionName: "claude",
            startCmd: "claude --session-id src --permission-mode auto",
            resumeCmd: "claude --resume src --permission-mode auto",
          }),
        ]),
        "p1",
      ),
    );
    bridge.CopyClaudeSessionForFork.mockResolvedValue(undefined);
    for (const id of ["pty-2", "pty-3", "pty-4"]) bridge.StartTerminalForRestore.mockResolvedValueOnce(id);

    await act(() => tabs.forkTerminal("p1", "pty-1"));
    await act(() => tabs.forkTerminal("p1", "pty-1"));
    await act(() => tabs.forkTerminal("p1", "pty-2"));

    const tab = (id: string) => collectTerminals(core.tree!).find((t) => t.id === id)!;
    const ownId = (id: string) => tab(id).startCmd!.match(/--session-id (\S+)$/)![1];
    const ids = ["pty-2", "pty-3", "pty-4"].map(ownId);
    expect(new Set(["src", ...ids]).size).toBe(4);
    for (const id of ["pty-2", "pty-3", "pty-4"]) {
      expect(tab(id).resumeCmd).toBe(`claude --resume ${ownId(id)} --permission-mode auto`);
    }
    expect(forkedSessionOf(tab("pty-2").startCmd)).toBe("src");
    expect(forkedSessionOf(tab("pty-3").startCmd)).toBe("src");
    expect(forkedSessionOf(tab("pty-4").startCmd)).toBe(ids[0]);
    expect(scheduleCmdInject).toHaveBeenCalledWith("pty-4", tab("pty-4").startCmd, undefined);
  });

  it("asks a fork its first prompt as it starts, images after it has", async () => {
    bridge.StartTerminal.mockResolvedValueOnce("pty-2").mockResolvedValueOnce("pty-3").mockRejectedValueOnce("no pty");
    const original = makeTerminal("pty-1", "Claude", { resumeCmd: "claude --resume src" });
    act(() => core.applyTree(makePaneLeaf("p1", [original]), "p1"));
    const ask = (prompt: string | string[]) =>
      act(() => tabs.forkTerminal("p1", "pty-1", undefined, undefined, prompt));

    expect(await ask("Why one component?")).toMatchObject({ id: "pty-2", historyKey: expect.any(String) });
    expect(scheduleCmdInject.mock.lastCall).toEqual([
      "pty-2",
      expect.stringMatching(/^claude --resume src --fork-session --session-id \S+ Why one component\?$/),
      undefined,
    ]);
    const fork = collectTerminals(core.tree!).find((t) => t.id === "pty-2")!;
    expect(fork.startCmd).not.toContain("Why one component");

    await ask(["Match ", " '/a.png' "]);
    expect(scheduleCmdInject.mock.lastCall).toEqual([
      "pty-3",
      expect.stringMatching(/--fork-session --session-id \S+$/),
      ["Match ", " '/a.png' "],
    ]);
    expect(await ask("again")).toBeNull();
  });

  it("opens a fork beside its original and new terminals at the end", async () => {
    act(() =>
      core.applyTree(
        makePaneLeaf("p1", [
          makeTerminal("pty-1", "Claude", { historyKey: "k1", actionName: "claude", resumeCmd: "claude --resume src" }),
          makeTerminal("pty-9", "Terminal 1"),
        ]),
        "p1",
      ),
    );
    bridge.CopyClaudeSessionForFork.mockResolvedValue(undefined);
    for (const id of ["pty-2", "pty-3"]) bridge.StartTerminalForRestore.mockResolvedValueOnce(id);
    bridge.StartTerminal.mockResolvedValueOnce("pty-4");

    await act(() => tabs.forkTerminal("p1", "pty-1"));
    expect((core.tree as PaneLeaf).activeTabIdx).toBe(1);
    await act(() => tabs.forkTerminal("p1", "pty-1"));
    await act(() => tabs.createTerminal());

    expect(tabStrip().map(([id]) => id)).toEqual(["pty-1", "pty-2", "pty-3", "pty-9", "pty-4"]);
  });

  it("tells a paired computer what to call the tab a fork or a reopened chat opens there", async () => {
    const look = { emoji: "✻", color: "claude", actionName: "claude" };
    act(() =>
      core.applyTree(
        makePaneLeaf("p1", [
          makeTerminal("pty-1", "Claude 2", { ...look, resumeCmd: "claude --resume src" }),
          makeTerminal("pty-9", "Terminal 1", { resumeCmd: "claude --resume other" }),
        ]),
        "p1",
      ),
    );
    bridge.CopyClaudeSessionForFork.mockResolvedValue(undefined);
    bridge.StartTerminalForRestore.mockReset().mockResolvedValueOnce("pty-2").mockResolvedValueOnce("pty-4");
    bridge.StartTerminal.mockReset().mockResolvedValueOnce("pty-3").mockResolvedValueOnce("pty-5").mockResolvedValueOnce("pty-6");

    await act(() => tabs.forkTerminal("p1", "pty-1"));
    expect(bridge.StartTerminalForRestore.mock.lastCall?.[4]).toEqual({ ...look, label: "Claude 2 · fork" });
    await act(() => tabs.forkTerminal("p1", "pty-9"));
    expect(bridge.StartTerminal.mock.lastCall?.[3]).toMatchObject({ label: "Terminal 1 · fork" });

    const closed = { label: "Checkout work", resumeCmd: "claude --resume old", closedAt: 1 };
    await act(() => tabs.resumeFromHistory({ ...closed, actionName: "claude" }));
    expect(bridge.StartTerminalForRestore.mock.lastCall?.[4]).toEqual({ label: "Checkout work", actionName: "claude" });
    await act(() => tabs.resumeFromHistory({ ...closed, sessionTitleSource: "manual" }));
    expect(bridge.StartTerminal.mock.lastCall?.[3]).toMatchObject({ label: "Checkout work", named: true });
    await act(() => tabs.resumeFromHistory({ ...closed, sessionTitle: "Say hi", sessionTitleSource: "host" }));
    expect(bridge.StartTerminal.mock.lastCall?.[3]).toMatchObject({ label: "Checkout work", named: undefined });
    expect(terminalDisplayLabel(collectTerminals(core.tree!).find((t) => t.id === "pty-6")!)).toBe("Say hi");
  });

  describe("a fork from one message", () => {
    const claudeTab = () =>
      act(() =>
        core.applyTree(
          makePaneLeaf("p1", [
            makeTerminal("pty-1", "Claude", {
              actionName: "claude",
              startCmd: "claude --session-id src --permission-mode auto",
              resumeCmd: "claude --resume src --permission-mode auto",
            }),
          ]),
          "p1",
        ),
      );
    const forked = () => collectTerminals(core.tree!).find((t) => t.id === "pty-2")!;

    beforeEach(() => {
      bridge.CopyClaudeSessionForFork.mockReset();
      bridge.StartTerminalForRestore.mockReset().mockResolvedValue("pty-2");
      vi.mocked(toast.info).mockClear();
      app.bulkDuplicate.mockClear();
    });

    it("resumes the conversation lpm cut at that message's turn", async () => {
      claudeTab();
      bridge.CopyClaudeSessionForFork.mockResolvedValue(true);

      await act(() => tabs.forkTerminal("p1", "pty-1", "u2"));

      const [, , , , at, forkId] = bridge.CopyClaudeSessionForFork.mock.calls[0];
      expect(at).toBe("u2");
      expect(forked().resumeCmd).toBe(`claude --resume ${forkId} --permission-mode auto`);
      expect(forked().startCmd).toBe(forked().resumeCmd);
      expect(toast.info).not.toHaveBeenCalled();
    });

    it("forks the whole conversation, and says so, where lpm can't cut it", async () => {
      claudeTab();
      bridge.CopyClaudeSessionForFork.mockResolvedValue(null);

      await act(() => tabs.forkTerminal("p1", "pty-1", "u2"));

      expect(forkedSessionOf(forked().startCmd)).toBe("src");
      expect(toast.info).toHaveBeenCalledTimes(1);
    });

    it("has the words asked about waiting in the fork's input", async () => {
      claudeTab();
      bridge.CopyClaudeSessionForFork.mockResolvedValue(true);

      await act(() => tabs.forkTerminal("p1", "pty-1", "u2", "> twice\n\n"));

      const draft = loadComposerDraft("pty-2", forked().historyKey);
      expect(draft?.tabs.map((tab) => tab.text)).toEqual(["> twice\n\n"]);
      const asked = collectTerminals(core.tree!).find((t) => t.id === "pty-1")!;
      expect(loadComposerDraft("pty-1", asked.historyKey)).toBeUndefined();
    });

    it("into a copy, checks the cut before the copy is made and cuts it there", async () => {
      claudeTab();
      bridge.CopyClaudeSessionForFork.mockResolvedValue(true);

      await act(() => tabs.forkTerminalIntoCopy("p1", "pty-1", "a1"));

      expect(bridge.CopyClaudeSessionForFork).toHaveBeenCalledWith("web", "web", "src", undefined, "a1");
      const [[, , { tasksPerCopy }]] = app.bulkDuplicate.mock.calls as unknown as [
        [string, number, { tasksPerCopy: { command: string; claudeSession: { at: string; forkId: string } }[][] }],
      ];
      const [[task]] = tasksPerCopy;
      expect(task.claudeSession).toEqual({ sourceProject: "web", sessionId: "src", at: "a1", forkId: expect.any(String) });
      expect(task.command).toBe(`claude --resume ${task.claudeSession.forkId} --permission-mode auto`);
    });
  });

  it("keeps every tab when several launches open a project with none", async () => {
    await launchTogether("pty-1", "pty-2");

    expect(tabStrip()).toEqual([
      ["pty-1", "Claude"],
      ["pty-2", "Claude 2"],
    ]);
  });

  it("names the agent a typed command launches before it reports, and none for others", async () => {
    bridge.StartTerminal.mockResolvedValueOnce("web-1").mockResolvedValueOnce("web-2");
    await act(async () => {
      await tabs.createTerminalWithCmd("claude", "claude --model opus");
      await tabs.createTerminalWithCmd("npm", "npm run dev");
    });
    expect(collectTerminals(core.treeRef.current!).map(tabAgent)).toEqual(["claude", null]);
  });

  it("says why a launch didn't start rather than rejecting", async () => {
    bridge.StartTerminalForConfig.mockRejectedValueOnce("no such directory");

    await act(() => tabs.createTerminalWithCmd("Claude", "claude", { configName: "claude" }));

    expect(toast.error).toHaveBeenCalledWith("Claude: no such directory");
    expect(tabStrip()).toEqual([]);
  });

  it("leaves a typed command at a new terminal's prompt, and none on a plain one", async () => {
    bridge.StartTerminal.mockResolvedValueOnce("t-typed").mockResolvedValueOnce("t-plain");

    await act(() => tabs.createTerminal(false, undefined, "npm test"));
    await act(() => tabs.createTerminal());

    expect(scheduleTypedInject.mock.calls).toEqual([["t-typed", "npm test"]]);
  });

  it("sends a Windows machine without Git Bash to Git for Windows", async () => {
    bridge.StartTerminal.mockRejectedValueOnce(
      "Git for Windows isn't installed. lpm runs terminals, services and agents in its Git Bash. Install it from git-scm.com/downloads/win, then try again.",
    );

    await act(() => tabs.createTerminal());

    const [title, options] = vi.mocked(toast.error).mock.calls[0];
    expect(title).toBe("Git for Windows isn't installed");
    options!.action!.onClick();
    expect(BrowserOpenURL).toHaveBeenCalledWith("https://git-scm.com/downloads/win");
  });
});

describe("resumeFromHistory", () => {
  const resumed = async (resumeCmd: string, prompt?: string) => {
    bridge.StartTerminal.mockResolvedValueOnce("pty-9");
    await act(async () => void (await tabs.resumeFromHistory({ label: "Claude", resumeCmd, closedAt: 1 }, false, prompt)));
    return scheduleCmdInject.mock.lastCall?.filter((arg: unknown) => arg !== undefined);
  };

  it("brings a Claude conversation back on the model and level set in it", async () => {
    bridge.ClaudeSessionChoices.mockResolvedValueOnce({ model: "sonnet", effort: "low", ultracode: null });
    expect(await resumed("claude --resume abc --effort high")).toEqual([
      "pty-9",
      "claude --model sonnet --effort low --resume abc",
    ]);
  });

  it("asks nothing for another agent's", async () => {
    bridge.ClaudeSessionChoices.mockClear();
    expect(await resumed("codex resume abc")).toEqual(["pty-9", "codex resume abc"]);
    expect(bridge.ClaudeSessionChoices).not.toHaveBeenCalled();
  });

  it("asks what it is given as the chat comes back", async () => {
    expect((await resumed("codex resume abc", "Link it from the menu"))?.join(" ")).toContain("Link it from the menu");
  });
});
