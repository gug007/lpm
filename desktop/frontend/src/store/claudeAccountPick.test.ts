import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  tabAccount: vi.fn(),
  setChoice: vi.fn(),
  requestMoves: vi.fn(),
  ok: vi.fn(),
  projects: [] as unknown[],
}));

vi.mock("../../bridge/commands", () => ({ TerminalClaudeAccount: mocks.tabAccount }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./app", () => ({ useAppStore: { getState: () => ({ projects: mocks.projects }) } }));
vi.mock("./claudeAccountPin", () => ({ setClaudeAccountChoice: mocks.setChoice }));
vi.mock("./orgAccountQuestion", () => ({ okToUseAccount: mocks.ok }));
vi.mock("./claudeTabMoves", () => ({ requestClaudeTabMoves: mocks.requestMoves }));

import { answerTabAccountQuestion, dismissTabAccountQuestion, pickClaudeAccount, useTabAccountQuestion } from "./claudeAccountPick";
import { useProjectClaudeTabs } from "./projectClaudeTabs";

const ACCOUNTS: Record<string, string> = { t1: "default", t2: "default", t3: "side" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.projects = [{ name: "lpm" }];
  mocks.setChoice.mockImplementation((names: string[]) => Promise.resolve(names));
  mocks.ok.mockResolvedValue(true);
  mocks.tabAccount.mockImplementation((id: string) => Promise.resolve(ACCOUNTS[id] ?? ""));
  useProjectClaudeTabs.setState({ byProject: { lpm: { ids: ["t1", "t2", "t3"], selected: "t1", working: ["t1"] } } });
  useTabAccountQuestion.setState({ question: null });
});

describe("pickClaudeAccount", () => {
  it("asks about every Claude tab when some run on another account", async () => {
    await pickClaudeAccount(["lpm"], { kind: "pin", id: "side" });
    expect(mocks.setChoice).not.toHaveBeenCalled();
    expect(useTabAccountQuestion.getState().question).toEqual({
      projectNames: ["lpm"],
      choice: { kind: "pin", id: "side" },
      account: "side",
      followers: [],
      asked: [
        {
          projectName: "lpm",
          tabs: [
            { id: "t1", from: "default" },
            { id: "t2", from: "default" },
            { id: "t3", from: "side" },
          ],
          selected: "t1",
        },
      ],
    });
  });

  it("pins straight away when every Claude tab already runs on the account", async () => {
    useProjectClaudeTabs.setState({ byProject: { lpm: { ids: ["t3"], selected: null, working: [] } } });
    await pickClaudeAccount(["lpm"], { kind: "pin", id: "side" });
    expect(mocks.setChoice).toHaveBeenCalledWith(["lpm"], { kind: "pin", id: "side" });
    expect(useTabAccountQuestion.getState().question).toBeNull();
  });

  it("reads the main login as its own account", async () => {
    useProjectClaudeTabs.setState({ byProject: { lpm: { ids: ["t1", "t2"], selected: "t1", working: [] } } });
    await pickClaudeAccount(["lpm"], { kind: "pin", id: "" });
    expect(mocks.setChoice).toHaveBeenCalledWith(["lpm"], { kind: "pin", id: "" });
  });

  it("pins straight away in a project without Claude tabs", async () => {
    useProjectClaudeTabs.setState({ byProject: {} });
    await pickClaudeAccount(["lpm"], { kind: "pin", id: "side" });
    expect(mocks.tabAccount).not.toHaveBeenCalled();
    expect(mocks.setChoice).toHaveBeenCalledWith(["lpm"], { kind: "pin", id: "side" });
  });

  it("never asks for a choice that isn't one account", async () => {
    await pickClaudeAccount(["lpm"], { kind: "main" });
    expect(mocks.setChoice).toHaveBeenCalledWith(["lpm"], { kind: "main" });
    expect(useTabAccountQuestion.getState().question).toBeNull();
  });

  it("changes nothing when the person won't use that account", async () => {
    mocks.ok.mockResolvedValue(false);
    await pickClaudeAccount(["lpm"], { kind: "pin", id: "side" });
    expect(mocks.ok).toHaveBeenCalledWith(["lpm"], "side", "project");
    expect(mocks.setChoice).not.toHaveBeenCalled();
    expect(useTabAccountQuestion.getState().question).toBeNull();
  });

  it("counts a tab whose account can't be read as on another one", async () => {
    mocks.tabAccount.mockRejectedValue(new Error("gone"));
    useProjectClaudeTabs.setState({ byProject: { lpm: { ids: ["t3"], selected: "t3", working: [] } } });
    await pickClaudeAccount(["lpm"], { kind: "pin", id: "side" });
    expect(useTabAccountQuestion.getState().question?.asked[0].tabs).toEqual([{ id: "t3", from: null }]);
  });
});

describe("answering", () => {
  beforeEach(() => pickClaudeAccount(["lpm"], { kind: "pin", id: "side" }));

  it("pins and moves the ticked tabs", async () => {
    await answerTabAccountQuestion(["t1", "t2"]);
    expect(mocks.setChoice).toHaveBeenCalledWith(["lpm"], { kind: "pin", id: "side" });
    expect(mocks.requestMoves).toHaveBeenCalledWith("lpm", ["t1", "t2"], "side");
    expect(useTabAccountQuestion.getState().question).toBeNull();
  });

  it("pins only, for new sessions", async () => {
    await answerTabAccountQuestion([]);
    expect(mocks.setChoice).toHaveBeenCalledWith(["lpm"], { kind: "pin", id: "side" });
    expect(mocks.requestMoves).not.toHaveBeenCalled();
  });

  it("leaves the tabs alone when the pin fails", async () => {
    mocks.setChoice.mockResolvedValue([]);
    await answerTabAccountQuestion(["t1"]);
    expect(mocks.requestMoves).not.toHaveBeenCalled();
  });

  it("changes nothing when dismissed", () => {
    dismissTabAccountQuestion();
    expect(useTabAccountQuestion.getState().question).toBeNull();
    expect(mocks.setChoice).not.toHaveBeenCalled();
  });
});

describe("several projects", () => {
  const side = { kind: "pin", id: "side" } as const;
  const names = ["lpm", "lpm-2", "lpm-3"];

  beforeEach(() =>
    useProjectClaudeTabs.setState({
      byProject: {
        lpm: { ids: ["t1", "t3"], selected: "t1", working: [] },
        "lpm-2": { ids: ["t2"], selected: null, working: [] },
        "lpm-3": { ids: ["t3"], selected: null, working: [] },
      },
    }),
  );

  it("asks once, about the projects whose tabs run on another account", async () => {
    await pickClaudeAccount(names, side);
    expect(mocks.ok).toHaveBeenCalledOnce();
    expect(mocks.ok).toHaveBeenCalledWith(names, "side", "project");
    const question = useTabAccountQuestion.getState().question;
    expect(question?.projectNames).toEqual(names);
    expect(question?.asked.map((p) => p.projectName)).toEqual(["lpm", "lpm-2"]);
  });

  it("pins every project and moves each one's ticked tabs in it", async () => {
    await pickClaudeAccount(names, side);
    await answerTabAccountQuestion(["t1", "t2"]);
    expect(mocks.setChoice).toHaveBeenCalledOnce();
    expect(mocks.setChoice).toHaveBeenCalledWith(names, side);
    expect(mocks.requestMoves.mock.calls).toEqual([
      ["lpm", ["t1"], "side"],
      ["lpm-2", ["t2"], "side"],
    ]);
  });

  it("leaves the tabs of a project that couldn't be pinned", async () => {
    mocks.setChoice.mockResolvedValue(["lpm-2", "lpm-3"]);
    await pickClaudeAccount(names, side);
    await answerTabAccountQuestion(["t1", "t2"]);
    expect(mocks.requestMoves.mock.calls).toEqual([["lpm-2", ["t2"], "side"]]);
  });

  it("does nothing without a project", async () => {
    await pickClaudeAccount([], side);
    expect(mocks.ok).not.toHaveBeenCalled();
    expect(mocks.setChoice).not.toHaveBeenCalled();
  });
});

describe("a project and its copies", () => {
  const side = { kind: "pin", id: "side" } as const;
  const tabs = (id: string) => ({ ids: [id], selected: id, working: [] });

  // lpm-1 follows lpm; lpm-2 has an account of its own.
  beforeEach(() => {
    mocks.projects = [
      { name: "lpm" },
      { name: "lpm-1", parentName: "lpm" },
      { name: "lpm-2", parentName: "lpm", claudeAccount: "work" },
      { name: "other", parentName: "elsewhere" },
      { name: "lpm-ssh", parentName: "lpm", isRemote: true },
    ];
    useProjectClaudeTabs.setState({
      byProject: { lpm: tabs("t1"), "lpm-1": tabs("t2"), "lpm-2": tabs("t4"), other: tabs("t5"), "lpm-ssh": tabs("t6") },
    });
  });

  it("asks about the tabs of the copies that follow the project, and no others", async () => {
    await pickClaudeAccount(["lpm"], side);
    const question = useTabAccountQuestion.getState().question!;
    expect(mocks.ok).toHaveBeenCalledWith(["lpm", "lpm-1"], "side", "project");
    expect(question.followers).toEqual(["lpm-1"]);
    expect(question.asked.map((p) => p.projectName)).toEqual(["lpm", "lpm-1"]);
  });

  it("asks when only a following copy has a tab to move", async () => {
    useProjectClaudeTabs.setState({ byProject: { lpm: tabs("t3"), "lpm-1": tabs("t2") } });
    await pickClaudeAccount(["lpm"], side);
    expect(useTabAccountQuestion.getState().question?.asked.map((p) => p.projectName)).toEqual(["lpm-1"]);
  });

  it("moves a following copy's tabs, setting only the project", async () => {
    await pickClaudeAccount(["lpm"], side);
    await answerTabAccountQuestion(["t1", "t2"]);
    expect(mocks.setChoice.mock.calls).toEqual([[["lpm"], side]]);
    expect(mocks.requestMoves.mock.calls).toEqual([
      ["lpm", ["t1"], "side"],
      ["lpm-1", ["t2"], "side"],
    ]);
  });

  it("moves no copy's tabs when the project's account can't be set", async () => {
    await pickClaudeAccount(["lpm"], side);
    mocks.setChoice.mockResolvedValue([]);
    await answerTabAccountQuestion(["t1", "t2"]);
    expect(mocks.requestMoves).not.toHaveBeenCalled();
  });

  it("picked for a copy, leaves the original and the other copies alone", async () => {
    await pickClaudeAccount(["lpm-2"], side);
    await answerTabAccountQuestion(["t4"]);
    expect(mocks.setChoice.mock.calls).toEqual([[["lpm-2"], side]]);
    expect(mocks.requestMoves.mock.calls).toEqual([["lpm-2", ["t4"], "side"]]);
  });
});
