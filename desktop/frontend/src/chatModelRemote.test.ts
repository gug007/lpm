import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  claude: vi.fn(),
  codex: vi.fn(),
  dialog: null as unknown,
  target: null as Record<string, unknown> | null,
  pick: { model: "opus", effort: "high" },
}));

vi.mock("./hooks/claudeModelSwitch", () => ({ applyClaude: mocks.claude }));
vi.mock("./hooks/codexModelSwitch", () => ({ applyCodex: mocks.codex }));
vi.mock("./agentModelReadback", () => ({ readAgentModel: async () => mocks.pick }));
vi.mock("./agentDialogScreen", () => ({ readAgentDialog: () => mocks.dialog }));
vi.mock("./agentModelCatalogLoad", () => ({ loadAgentModels: vi.fn() }));
vi.mock("./conversation/heldFromPanel", () => ({ openPanelEsc: () => null }));
vi.mock("./notifications/toast", () => ({ toast: { error: vi.fn() } }));
vi.mock("./components/InteractivePane", () => ({
  captureInteractivePaneLog: () => "",
  hasInteractivePaneSession: () => true,
  isInteractivePaneSessionDead: () => false,
}));
vi.mock("./store/agentModelPicks", () => ({ agentModelPick: () => mocks.pick, agentModelName: () => "Opus 5.6" }));
vi.mock("./store/terminalTargets", () => ({ sendToTerminal: vi.fn(), terminalTarget: () => mocks.target }));

import { answerChatModel, tapCommit } from "./chatModelRemote";

const ask = (pick?: { model?: string; effort?: string }) => answerChatModel({ project: "storefront", terminalId: "t1", pick });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.dialog = null;
  mocks.target = { id: "t1", agent: "claude" };
  mocks.pick = { model: "opus", effort: "high" };
});

describe("answerChatModel", () => {
  it("says what the chat runs on, with the menu's models and that model's levels", async () => {
    const answer = await ask();
    if (!answer.ok) throw new Error(answer.error);
    expect(answer.model).toMatchObject({ cli: "claude", model: "opus", effort: "high", label: "Opus 5.6", effortLabel: "High" });
    expect([...answer.model.models, ...answer.model.more].map((m) => m.value)).toEqual(
      expect.arrayContaining(["fable", "opus", "sonnet", "haiku"]),
    );
    expect(answer.model.models.find((m) => m.value === "opus")?.label).toBe("Opus 5.6");
    expect(answer.model.efforts.map((e) => e.value)).toContain("ultracode");
    expect(mocks.claude).not.toHaveBeenCalled();
  });

  it("switches as the menu does and answers with what runs after", async () => {
    mocks.claude.mockImplementation(async (run: { target: object }) => {
      mocks.pick = { model: "sonnet", effort: "high" };
      return run.target;
    });
    const answer = await ask({ model: "sonnet" });
    expect(mocks.claude.mock.calls[0][0].target).toEqual({ model: "sonnet", effort: "high" });
    expect(answer).toMatchObject({ ok: true, model: { model: "sonnet" } });
  });

  it("hands back why a switch didn't go through", async () => {
    mocks.target = { id: "t1", agent: "codex" };
    mocks.codex.mockImplementation(async (run: { fail: (why: string) => void }) => {
      run.fail("Couldn't open Codex's model picker — is it mid-turn?");
      return false;
    });
    expect(await ask({ effort: "low" })).toEqual({ ok: false, error: "Couldn't open Codex's model picker — is it mid-turn?" });
  });

  it("types nothing while the agent asks something or once it has quit", async () => {
    mocks.dialog = {};
    expect(await ask({ model: "sonnet" })).toMatchObject({ ok: false });
    mocks.dialog = null;
    mocks.target = { id: "t1", agent: "claude", ended: true };
    expect(await ask()).toMatchObject({ ok: false });
    mocks.target = { id: "t1", agent: "gemini" };
    expect(await ask()).toMatchObject({ ok: false });
    expect(mocks.claude).not.toHaveBeenCalled();
  });
});

describe("tapCommit", () => {
  const now = { model: "opus", effort: "high" };
  it("sends nothing for what already runs", () => {
    expect(tapCommit("claude", now, { model: "opus" })).toBeNull();
    expect(tapCommit("claude", now, { effort: "high" })).toBeNull();
  });
  it("carries the level only to a model that takes it", () => {
    expect(tapCommit("claude", { model: "opus", effort: "ultracode" }, { model: "haiku" })).toEqual({ model: "haiku" });
    expect(tapCommit("claude", now, { model: "sonnet" })).toEqual({ model: "sonnet", effort: "high" });
  });
  it("turns Ultracode off when it is on", () => {
    expect(tapCommit("claude", now, { effort: "ultracode" })).toEqual({ effort: "ultracode" });
    expect(tapCommit("claude", { model: "opus", effort: "ultracode" }, { effort: "ultracode" })).toEqual({ effort: "ultracode off" });
  });
});
