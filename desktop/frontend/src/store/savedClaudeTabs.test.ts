import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PersistedTab } from "../terminals";

const h = vi.hoisted(() => ({
  tabs: [] as unknown[],
  active: 0,
  running: new Map<string, string>(),
  holders: new Map<string, string>(),
  move: vi.fn(),
  request: vi.fn(),
  dropContinue: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("../../bridge/commands", () => ({
  LoadTerminals: vi.fn(),
  SaveTerminals: vi.fn(),
  TerminalExists: async (id: string) => h.running.has(id),
  TerminalClaudeAccount: async (id: string) => h.running.get(id) ?? null,
  ClaudeSessionAccount: async (_project: string, session: string) => h.holders.get(session) ?? null,
  MoveSavedClaudeSession: h.move,
}));
vi.mock("./claudeTabMoves", () => ({ requestClaudeTabMoves: h.request }));
vi.mock("../sendLater/limitContinue", () => ({ dropContinueAtReset: h.dropContinue }));
vi.mock("../notifications/toast", () => ({ toast: h.toast }));
vi.mock("../terminals", async (original) => ({
  ...(await original<typeof import("../terminals")>()),
  getProjectTerminals: () => ({ panes: { kind: "leaf", activeTabIdx: h.active, tabs: h.tabs } }),
}));

import { useProjectClaudeTabs } from "./projectClaudeTabs";
import { moveSavedClaudeTabs, savedClaudeTabs, saySavedTabsMoved } from "./savedClaudeTabs";

const claude = (session: string, extra: Partial<PersistedTab> = {}): PersistedTab => ({
  label: "Claude",
  startCmd: "claude",
  resumeCmd: `claude --resume ${session}`,
  ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.active = 0;
  h.running = new Map();
  h.holders = new Map([["s1", "work"], ["s2", "side"]]);
  h.move.mockResolvedValue(undefined);
  useProjectClaudeTabs.setState({ byProject: {} });
});

describe("savedClaudeTabs", () => {
  it("lists a tab that isn't running by its conversation, on the account holding it", async () => {
    h.tabs = [claude("s1", { sessionTitle: "Fix checkout", keptId: "app-4" }), claude("s2", { label: "Notes" })];
    expect(await savedClaudeTabs("app")).toEqual({
      projectName: "app",
      tabs: [
        { id: "s1", from: "work", closed: true },
        { id: "s2", from: "side", closed: true },
      ],
      selected: null,
      names: { s1: "Fix checkout", s2: "Notes" },
    });
  });

  it("lists one the terminal host kept running by its terminal, selected if it was on screen", async () => {
    h.running = new Map([["app-4", "work"]]);
    h.tabs = [claude("s1", { keptId: "app-4" }), claude("s2")];
    const { tabs, selected } = await savedClaudeTabs("app");
    expect(tabs).toEqual([
      { id: "app-4", from: "work", session: "s1" },
      { id: "s2", from: "side", closed: true },
    ]);
    expect(selected).toBe("app-4");
  });

  it("calls a renamed tab by its new name", async () => {
    h.tabs = [claude("s1", { label: "Mine", sessionTitle: "Fix checkout", sessionTitleSource: "manual" })];
    expect((await savedClaudeTabs("app")).names).toEqual({ s1: "Mine" });
  });

  it("leaves out what has no Claude conversation to move", async () => {
    h.tabs = [
      { label: "Terminal 1" },
      claude("s1", { agentEnded: true }),
      claude("never-saved"),
      { label: "Codex", startCmd: "codex", resumeCmd: "codex resume s2" },
      { label: "Claude", startCmd: "claude" },
    ];
    expect((await savedClaudeTabs("app")).tabs).toEqual([]);
  });

  it("lists two tabs of one conversation once", async () => {
    h.tabs = [claude("s1"), claude("s1", { label: "Again" })];
    expect((await savedClaudeTabs("app")).tabs).toEqual([{ id: "s1", from: "work", closed: true }]);
  });

  it("leaves a tab a paired computer opened here to that computer, unless it still runs or comes back here", async () => {
    h.running = new Map([["app-7", "side"]]);
    h.tabs = [claude("s1", { id: "app-6" }), claude("s2", { id: "app-7" }), claude("s1", { id: "app-8", restoreHere: true })];
    expect((await savedClaudeTabs("app")).tabs).toEqual([
      { id: "app-7", from: "side", session: "s2" },
      { id: "s1", from: "work", closed: true },
    ]);
  });

  it("has nothing for a project without saved tabs", async () => {
    h.tabs = [];
    expect((await savedClaudeTabs("app")).tabs).toEqual([]);
  });
});

describe("moveSavedClaudeTabs", () => {
  const moves = [
    { projectName: "app", session: "s1" },
    { projectName: "app-1", session: "s2" },
  ];

  const moveAndSay = async () => saySavedTabsMoved(await moveSavedClaudeTabs(moves, "new"), "Personal");

  it("moves each conversation and says where the tabs will open", async () => {
    await moveAndSay();
    expect(h.move.mock.calls).toEqual([
      ["app", "s1", "new"],
      ["app-1", "s2", "new"],
    ]);
    expect(h.toast.success).toHaveBeenCalledWith("2 tabs that aren't running will open on Personal");
    expect(h.toast.error).not.toHaveBeenCalled();
  });

  it("goes on after one that fails, and says so", async () => {
    h.move.mockRejectedValueOnce("disk full");
    await moveAndSay();
    expect(h.toast.success).toHaveBeenCalledWith("1 tab that isn't running will open on Personal");
    expect(h.toast.error).toHaveBeenCalledWith("Couldn't move 1 tab to Personal: disk full");
  });

  // It would be typed into the conversation on its new account, hours later.
  it("drops what was to continue a moved conversation once its old account's limit reset", async () => {
    h.tabs = [claude("s1", { historyKey: "k1" }), claude("s2", { historyKey: "k2" }), claude("s1", { historyKey: "k3" }), claude("s1")];
    h.move.mockImplementation(async (_project: string, session: string) => {
      if (session === "s2") throw "disk full";
    });
    await moveSavedClaudeTabs([moves[0], { projectName: "app", session: "s2" }], "new");
    expect(h.dropContinue.mock.calls).toEqual([["app", "k1"], ["app", "k3"]]);
  });

  // Claude writes to a conversation by its path: moved from under it, the rest
  // of the conversation would start a file of its own.
  it("leaves one whose project was opened meanwhile to that project, where it runs", async () => {
    useProjectClaudeTabs.setState({ byProject: { app: { ids: [], selected: null, working: [], waiting: [] } } });
    await moveAndSay();
    expect(h.move.mock.calls).toEqual([["app-1", "s2", "new"]]);
    expect(h.request.mock.calls).toEqual([["app", ["s1"], "new"]]);
    expect(h.toast.success).toHaveBeenCalledWith("1 tab that isn't running will open on Personal");
  });
});
