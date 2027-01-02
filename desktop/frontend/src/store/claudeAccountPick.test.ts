import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  tabAccount: vi.fn(),
  setChoice: vi.fn(),
  requestMoves: vi.fn(),
  ok: vi.fn(),
  saved: vi.fn(),
  moveSaved: vi.fn(),
  say: vi.fn(),
  askAway: vi.fn(),
  tabsThere: vi.fn(),
  moveThere: vi.fn(),
  moveAway: vi.fn(),
  away: [] as unknown[],
  visit: vi.fn(),
  toast: { loading: vi.fn(), dismiss: vi.fn() },
  mirror: false,
  projects: [] as unknown[],
}));

vi.mock("../../bridge/commands", () => ({ TerminalClaudeAccount: mocks.tabAccount }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("./app", () => ({ useAppStore: { getState: () => ({ projects: mocks.projects, markVisited: mocks.visit }) } }));
vi.mock("./claudeAccountPin", () => ({ setClaudeAccountChoice: mocks.setChoice }));
vi.mock("./orgAccountQuestion", () => ({ okToUseAccount: mocks.ok }));
vi.mock("../mirror", () => ({
  get IS_MIRROR_WINDOW() {
    return mocks.mirror;
  },
}));
vi.mock("./savedClaudeTabs", () => ({
  savedClaudeTabs: mocks.saved,
  moveSavedClaudeTabs: mocks.moveSaved,
  saySavedTabsMoved: mocks.say,
}));
vi.mock("./awayClaudeTabs", () => ({
  askAwayClaudeTabs: mocks.askAway,
  forgetAwayClaudeTabs: vi.fn(),
  claudeTabsThere: mocks.tabsThere,
  moveClaudeTabsThere: mocks.moveThere,
  moveAwayClaudeTabs: mocks.moveAway,
  awayChanges: (a: { slug: string; on: boolean }, ids: string[]) => a.on || ids.some((id) => id.startsWith(`peer-${a.slug}-`)),
  useAwayClaudeTabs: { getState: () => ({ away: mocks.away }) },
}));
vi.mock("./claudeAccountName", () => ({ claudeAccountName: (_p: string, id: string) => id, claudeMachine: () => undefined }));
vi.mock("./machineClaude", () => ({ useMachineClaudeStore: { getState: () => ({ aliases: { abcdef12: "Studio" } }) } }));
vi.mock("../notifications/toast", () => ({ toast: mocks.toast }));
vi.mock("./claudeTabMoves", () => ({ requestClaudeTabMoves: mocks.requestMoves }));

import { answerTabAccountQuestion, dismissTabAccountQuestion, pickClaudeAccount, useTabAccountQuestion } from "./claudeAccountPick";
import { useProjectClaudeTabs } from "./projectClaudeTabs";

const ACCOUNTS: Record<string, string> = { t1: "default", t2: "default", t3: "side" };
const side = { kind: "pin", id: "side" } as const;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.mirror = false;
  mocks.moveSaved.mockResolvedValue({ moved: 0, failed: [] });
  mocks.away = [];
  mocks.tabsThere.mockRejectedValue(new Error("not connected"));
  mocks.projects = [{ name: "lpm" }];
  mocks.setChoice.mockImplementation((names: string[]) => Promise.resolve(names));
  mocks.ok.mockResolvedValue(true);
  mocks.saved.mockImplementation(async (projectName: string) => ({ projectName, tabs: [], selected: null, names: {} }));
  mocks.tabAccount.mockImplementation((id: string) => Promise.resolve(ACCOUNTS[id] ?? ""));
  useProjectClaudeTabs.setState({ byProject: { lpm: { ids: ["t1", "t2", "t3"], selected: "t1", working: ["t1"], waiting: [] } } });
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
    useProjectClaudeTabs.setState({ byProject: { lpm: { ids: ["t3"], selected: null, working: [], waiting: [] } } });
    await pickClaudeAccount(["lpm"], { kind: "pin", id: "side" });
    expect(mocks.setChoice).toHaveBeenCalledWith(["lpm"], { kind: "pin", id: "side" });
    expect(useTabAccountQuestion.getState().question).toBeNull();
  });

  it("reads the main login as its own account", async () => {
    useProjectClaudeTabs.setState({ byProject: { lpm: { ids: ["t1", "t2"], selected: "t1", working: [], waiting: [] } } });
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
    useProjectClaudeTabs.setState({ byProject: { lpm: { ids: ["t3"], selected: "t3", working: [], waiting: [] } } });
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
  const names = ["lpm", "lpm-2", "lpm-3"];

  beforeEach(() =>
    useProjectClaudeTabs.setState({
      byProject: {
        lpm: { ids: ["t1", "t3"], selected: "t1", working: [], waiting: [] },
        "lpm-2": { ids: ["t2"], selected: null, working: [], waiting: [] },
        "lpm-3": { ids: ["t3"], selected: null, working: [], waiting: [] },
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
  const tabs = (id: string) => ({ ids: [id], selected: id, working: [], waiting: [] });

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

  it("asks about the tabs of the copies that follow the project, then of those with their own account", async () => {
    await pickClaudeAccount(["lpm"], side);
    const question = useTabAccountQuestion.getState().question!;
    expect(mocks.ok).toHaveBeenCalledWith(["lpm"], "side", "project");
    expect(question.asked.map((p) => [p.projectName, p.own, p.selected])).toEqual([
      ["lpm", undefined, "t1"],
      ["lpm-1", undefined, "t2"],
      ["lpm-2", true, null],
    ]);
  });

  it("doesn't ask when only a copy with its own account has a tab elsewhere", async () => {
    useProjectClaudeTabs.setState({ byProject: { lpm: tabs("t3"), "lpm-2": tabs("t4") } });
    await pickClaudeAccount(["lpm"], side);
    expect(useTabAccountQuestion.getState().question).toBeNull();
    expect(mocks.setChoice).toHaveBeenCalledOnce();
  });

  it("moves the tab of a copy with its own account, leaving that account be", async () => {
    await pickClaudeAccount(["lpm"], side);
    await answerTabAccountQuestion(["t4"]);
    expect(mocks.setChoice.mock.calls).toEqual([[["lpm"], side]]);
    expect(mocks.requestMoves.mock.calls).toEqual([["lpm-2", ["t4"], "side"]]);
  });

  it("asks before the tab of a copy with its own account goes to one an organization may pay for", async () => {
    await pickClaudeAccount(["lpm"], side);
    mocks.ok.mockClear();
    mocks.ok.mockResolvedValue(false);
    await answerTabAccountQuestion(["t1", "t4"]);
    expect(mocks.ok.mock.calls).toEqual([[["lpm-2"], "side", "tab"]]);
    expect(mocks.requestMoves.mock.calls).toEqual([["lpm", ["t1"], "side"]]);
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

describe("a copy not opened since lpm started", () => {
  const open = { ids: ["t1"], selected: "t1", working: [], waiting: [] };
  const savedTabs = [
    { id: "s1", from: "default", closed: true },
    { id: "kept", from: "default", session: "s2" },
  ];

  beforeEach(async () => {
    mocks.projects = [{ name: "lpm" }, { name: "lpm-1", parentName: "lpm" }];
    useProjectClaudeTabs.setState({ byProject: { lpm: open } });
    mocks.saved.mockImplementation(async (projectName: string) => ({ projectName, tabs: savedTabs, selected: null }));
    await pickClaudeAccount(["lpm"], side);
  });

  it("has its saved tabs asked about too", () => {
    const asked = useTabAccountQuestion.getState().question!.asked;
    expect(asked.map((p) => [p.projectName, p.tabs.map((t) => t.id)])).toEqual([
      ["lpm", ["t1"]],
      ["lpm-1", ["s1", "kept"]],
    ]);
  });

  it("stays closed while the conversation of its tab moves", async () => {
    mocks.moveSaved.mockResolvedValue({ moved: 1, failed: [] });
    await answerTabAccountQuestion(["s1"]);
    expect(mocks.moveSaved).toHaveBeenCalledWith([{ projectName: "lpm-1", session: "s1" }], "side");
    expect(mocks.say).toHaveBeenCalledWith({ moved: 1, failed: [] }, "side");
    expect(mocks.visit).not.toHaveBeenCalled();
    expect(mocks.requestMoves).not.toHaveBeenCalled();
  });

  it("is opened to move a tab still running in it, once the ones that aren't have moved", async () => {
    let moved = () => {};
    mocks.moveSaved.mockReturnValue(new Promise((done) => (moved = () => done({ moved: 1, failed: [] }))));
    const answered = answerTabAccountQuestion(["s1", "kept"]);
    await vi.waitFor(() => expect(mocks.moveSaved).toHaveBeenCalled());
    expect(mocks.visit).not.toHaveBeenCalled();
    moved();
    await answered;
    expect(mocks.visit).toHaveBeenCalledWith("lpm-1");
    expect(mocks.requestMoves.mock.calls).toEqual([["lpm-1", ["kept"], "side", { kept: "s2" }]]);
  });

  it("is left out in a detached window, which can't tell whether its tabs run in the main one", async () => {
    mocks.mirror = true;
    mocks.saved.mockClear();
    await pickClaudeAccount(["lpm"], side);
    expect(mocks.saved).not.toHaveBeenCalled();
    expect(useTabAccountQuestion.getState().question!.asked.map((p) => p.projectName)).toEqual(["lpm"]);
  });

  it("with its own account, keeps its tabs too when the account can't be set", async () => {
    mocks.projects = [{ name: "lpm" }, { name: "lpm-1", parentName: "lpm", claudeAccount: "work" }];
    await pickClaudeAccount(["lpm"], side);
    mocks.setChoice.mockResolvedValue([]);
    await answerTabAccountQuestion(["s1", "kept"]);
    expect(mocks.moveSaved).not.toHaveBeenCalled();
    expect(mocks.requestMoves).not.toHaveBeenCalled();
  });

  it("keeps its tabs where they are when the account can't be set", async () => {
    mocks.setChoice.mockResolvedValue([]);
    await answerTabAccountQuestion(["s1", "kept"]);
    expect(mocks.moveSaved).not.toHaveBeenCalled();
    expect(mocks.requestMoves).not.toHaveBeenCalled();
  });
});

it("says nothing of the tabs of an unopened project it can't read: on a paired machine or over SSH", async () => {
  mocks.projects = [{ name: "peer-abcdef12-web" }, { name: "ssh", isRemote: true }];
  useProjectClaudeTabs.setState({ byProject: {} });
  await pickClaudeAccount(["peer-abcdef12-web", "ssh"], side);
  expect(mocks.saved).not.toHaveBeenCalled();
});

describe("a connected computer with the same project", () => {
  it("is asked about its tabs along with the question, and changes once ticked", async () => {
    await pickClaudeAccount(["lpm"], side);
    expect(mocks.askAway).toHaveBeenCalledWith(["lpm"], "side");
    mocks.away = [{ slug: "aaaaaaaa", on: true }, { slug: "bbbbbbbb", on: false }];
    await answerTabAccountQuestion(["t1", "peer-aaaaaaaa-t9"]);
    expect(mocks.requestMoves.mock.calls).toEqual([["lpm", ["t1"], "side"]]);
    expect(mocks.moveAway.mock.calls).toEqual([[mocks.away[0], ["t1", "peer-aaaaaaaa-t9"], ["lpm"]]]);
  });

  it("changes for new sessions only as well, when shown as changing by its ticked tabs", async () => {
    await pickClaudeAccount(["lpm"], side);
    mocks.away = [{ slug: "aaaaaaaa", on: false }, { slug: "bbbbbbbb", on: false }];
    await answerTabAccountQuestion([], ["t1", "peer-aaaaaaaa-t9"]);
    expect(mocks.requestMoves).not.toHaveBeenCalled();
    expect(mocks.moveAway.mock.calls).toEqual([[mocks.away[0], [], ["lpm"]]]);
  });

  it("keeps its account when the one here can't be set", async () => {
    await pickClaudeAccount(["lpm"], side);
    mocks.away = [{ slug: "aaaaaaaa", on: true }];
    mocks.setChoice.mockResolvedValue([]);
    await answerTabAccountQuestion(["t1", "peer-aaaaaaaa-t9"]);
    expect(mocks.moveAway).not.toHaveBeenCalled();
  });

  it("isn't asked when nothing here has to move", async () => {
    useProjectClaudeTabs.setState({ byProject: { lpm: { ids: ["t3"], selected: "t3", working: [], waiting: [] } } });
    await pickClaudeAccount(["lpm"], side);
    expect(mocks.askAway).not.toHaveBeenCalled();
  });
});

describe("a project on a paired computer", () => {
  const PEER = "peer-abcdef12-web";
  const theirs = [
    { projectName: PEER, tabs: [{ id: "peer-abcdef12-t1", from: "main" }], selected: "peer-abcdef12-t1" },
    { projectName: `${PEER}-1`, tabs: [{ id: "peer-abcdef12-s1", from: "main", closed: true }], selected: null },
  ];

  beforeEach(() => {
    mocks.projects = [{ name: PEER }, { name: `${PEER}-1`, parentName: PEER }];
    useProjectClaudeTabs.setState({ byProject: {} });
  });

  it("has that computer tell its tabs, those of copies it hasn't opened included, and move them", async () => {
    mocks.tabsThere.mockResolvedValue(theirs);
    await pickClaudeAccount([PEER], side);
    expect(mocks.tabsThere).toHaveBeenCalledWith("abcdef12", [PEER]);
    expect(useTabAccountQuestion.getState().question).toMatchObject({ asked: theirs, there: "abcdef12" });
    await answerTabAccountQuestion(["peer-abcdef12-s1"]);
    expect(mocks.moveThere).toHaveBeenCalledWith("abcdef12", [PEER], [theirs[1]], "side");
    expect(mocks.requestMoves).not.toHaveBeenCalled();
  });

  it("goes by the tabs open here when that computer can't tell", async () => {
    mocks.tabsThere.mockRejectedValue(new Error("Command project_claude_tabs not found"));
    useProjectClaudeTabs.setState({ byProject: { [PEER]: { ids: ["t1"], selected: "t1", working: [], waiting: [] } } });
    await pickClaudeAccount([PEER], side);
    const question = useTabAccountQuestion.getState().question!;
    expect(question.asked.map((p) => p.projectName)).toEqual([PEER]);
    expect(question).not.toHaveProperty("there");
    await answerTabAccountQuestion(["t1"]);
    expect(mocks.requestMoves.mock.calls).toEqual([[PEER, ["t1"], "side"]]);
    expect(mocks.moveThere).not.toHaveBeenCalled();
  });

  it("starts from the tab on this screen when the project is open here", async () => {
    mocks.tabsThere.mockResolvedValue(theirs);
    useProjectClaudeTabs.setState({ byProject: { [PEER]: { ids: ["peer-abcdef12-t2"], selected: "peer-abcdef12-t2", working: [], waiting: [] } } });
    await pickClaudeAccount([PEER], side);
    expect(useTabAccountQuestion.getState().question!.asked.map((p) => p.selected)).toEqual(["peer-abcdef12-t2", null]);
  });

  it("goes by the last pick, however late it answers the one before", async () => {
    let late = (_tabs: unknown) => {};
    mocks.tabsThere.mockReturnValueOnce(new Promise((done) => (late = done)));
    const first = pickClaudeAccount([PEER], side);
    await vi.waitFor(() => expect(mocks.tabsThere).toHaveBeenCalled());
    mocks.tabsThere.mockResolvedValue([]);
    await pickClaudeAccount([PEER], { kind: "pin", id: "work" });
    late([]);
    await first;
    expect(mocks.setChoice.mock.calls).toEqual([[[PEER], { kind: "pin", id: "work" }]]);
  });

  it("doesn't wait long for it, and says what it waits for", async () => {
    vi.useFakeTimers();
    mocks.toast.loading.mockReturnValue("checking");
    mocks.tabsThere.mockReturnValue(new Promise(() => {}));
    const picked = pickClaudeAccount([PEER], side);
    await vi.advanceTimersByTimeAsync(300);
    expect(mocks.toast.loading).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(mocks.toast.loading).toHaveBeenCalledWith("Checking the Claude tabs on Studio…");
    expect(mocks.toast.dismiss).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(4_500);
    await picked;
    expect(mocks.toast.dismiss).toHaveBeenCalledWith("checking");
    expect(mocks.setChoice).toHaveBeenCalledWith([PEER], side);
    vi.useRealTimers();
  });

  it("says nothing of a computer that answers at once", async () => {
    mocks.tabsThere.mockResolvedValue(theirs);
    await pickClaudeAccount([PEER], side);
    expect(mocks.toast.loading).not.toHaveBeenCalled();
    expect(mocks.toast.dismiss).not.toHaveBeenCalled();
  });

  // The open question went away unanswered, and its pick with it.
  it("asks after the question about another project that opened while it took its time", async () => {
    let late = (_tabs: unknown) => {};
    mocks.tabsThere.mockReturnValueOnce(new Promise((done) => (late = done)));
    const first = pickClaudeAccount([PEER], side);
    await vi.waitFor(() => expect(mocks.tabsThere).toHaveBeenCalled());
    mocks.projects = [...mocks.projects, { name: "lpm" }];
    useProjectClaudeTabs.setState({ byProject: { lpm: { ids: ["t1"], selected: "t1", working: [], waiting: [] } } });
    await pickClaudeAccount(["lpm"], side);
    mocks.tabsThere.mockResolvedValue([theirs[1]]);
    late(theirs);
    await new Promise((done) => setTimeout(done, 20));
    expect(useTabAccountQuestion.getState().question?.projectNames).toEqual(["lpm"]);

    await answerTabAccountQuestion(["t1"]);
    await first;
    expect(mocks.setChoice.mock.calls).toEqual([[["lpm"], side]]);
    expect(useTabAccountQuestion.getState().question).toMatchObject({ projectNames: [PEER], asked: [theirs[1]] });
  });

  it("changes at once behind another project's question when it has nothing to ask", async () => {
    useProjectClaudeTabs.setState({ byProject: { lpm: { ids: ["t1"], selected: "t1", working: [], waiting: [] } } });
    await pickClaudeAccount(["lpm"], side);
    mocks.tabsThere.mockResolvedValue([]);
    await pickClaudeAccount([PEER], side);
    expect(mocks.setChoice.mock.calls).toEqual([[[PEER], side]]);
    expect(useTabAccountQuestion.getState().question?.projectNames).toEqual(["lpm"]);
  });

  it("leaves the tabs of a copy with its own account when its project's can't be set", async () => {
    mocks.projects = [{ name: PEER }, { name: `${PEER}-1`, parentName: PEER, claudeAccount: "work" }, { name: "peer-abcdef12-api" }];
    const own = { ...theirs[1], own: true };
    mocks.tabsThere.mockResolvedValue([theirs[0], { projectName: "peer-abcdef12-api", tabs: [{ id: "peer-abcdef12-t4", from: "main" }], selected: null }, own]);
    await pickClaudeAccount([PEER, "peer-abcdef12-api"], side);
    mocks.setChoice.mockResolvedValue(["peer-abcdef12-api"]);
    await answerTabAccountQuestion(["peer-abcdef12-t1", "peer-abcdef12-t4", "peer-abcdef12-s1"]);
    expect(mocks.moveThere).toHaveBeenCalledWith("abcdef12", ["peer-abcdef12-api"], [expect.objectContaining({ projectName: "peer-abcdef12-api" })], "side");
  });
});
