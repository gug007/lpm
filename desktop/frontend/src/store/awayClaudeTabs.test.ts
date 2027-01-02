import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  peer: vi.fn(),
  choose: vi.fn(),
  ok: vi.fn(),
  move: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("../../bridge/commands", () => ({ PeerInvoke: h.peer }));
vi.mock("../../bridge/runtime", () => ({ EventsOn: () => () => {} }));
vi.mock("../mirror", () => ({ IS_MIRROR_WINDOW: false }));
vi.mock("../peer/route", () => ({ watchConnectedPeers: () => () => {}, subscribeEveryPeer: () => () => {} }));
vi.mock("../peer/claudeTabsHere", () => ({
  CLAUDE_TABS: "project_claude_tabs",
  MOVE_CLAUDE_TABS: "move_project_claude_tabs",
}));
vi.mock("../notifications/toast", () => ({ toast: h.toast }));
vi.mock("./claudeAccountPin", () => ({ setClaudeAccountChoice: h.choose }));
vi.mock("./orgAccountQuestion", () => ({ okToUseAccount: h.ok }));
vi.mock("./claudeTabMoving", async (original) => ({
  ...(await original<typeof import("./claudeTabMoving")>()),
  moveClaudeTabs: h.move,
}));

import type { ProjectInfo } from "../types";
import { useAccountsStore } from "./accounts";
import { useAppStore } from "./app";
import {
  askAwayClaudeTabs,
  awayChanges,
  changeAwayToo,
  forgetAwayClaudeTabs,
  moveAwayClaudeTabs,
  pickAwayAccount,
  sameLoginThere,
  useAwayClaudeTabs,
} from "./awayClaudeTabs";
import type { ClaudePool } from "./claudePool";
import { useMachineClaudeStore } from "./machineClaude";
import { useProjectClaudeTabs } from "./projectClaudeTabs";

const SLUG = "abcdef12";
const peer = (name: string) => `peer-${SLUG}-${name}`;
const login = (email: string, signedIn = true) => ({ email, signedIn });
const THERE = {
  accounts: [{ id: "w7", label: "Work" }],
  statuses: { default: login("home@example.com"), w7: login("Work@example.com") },
};
const ANSWER = [
  { projectName: "web", selected: "web-4", tabs: [{ id: "web-4", from: "default" }], names: { "web-4": "Fix login" } },
  { projectName: "web-1", selected: null, tabs: [{ id: "s1", from: "default", closed: true }], names: { s1: "Notes" } },
];
const answers = (tabs: unknown, move: unknown = { found: 2, failed: [] }) =>
  h.peer.mockImplementation(async (_slug: string, cmd: string) => {
    const said = { host_claude_accounts: { ...THERE, statuses: Object.entries(THERE.statuses).map(([id, s]) => ({ id, ...s })) }, project_claude_tabs: tabs, move_project_claude_tabs: move }[cmd];
    if (said instanceof Error) throw said;
    return said;
  });
const away = () => useAwayClaudeTabs.getState().away[0];

beforeEach(() => {
  vi.clearAllMocks();
  h.ok.mockResolvedValue(true);
  h.choose.mockImplementation(async (names: string[]) => names);
  h.move.mockResolvedValue({ moved: 0, failed: [] });
  useAppStore.setState({ projects: [{ name: "web" }, { name: peer("web") }, { name: peer("api") }] as ProjectInfo[] });
  useAccountsStore.setState({
    accounts: [{ id: "a1", label: "Job" }],
    statuses: { default: login("home@example.com"), a1: login("work@example.com") },
  });
  useMachineClaudeStore.setState({ machines: {}, aliases: { [SLUG]: "Studio" } });
  useProjectClaudeTabs.setState({ byProject: {} });
  useAwayClaudeTabs.setState({ away: [] });
});

describe("the account there", () => {
  const plans = (of: Record<string, string>) =>
    ({ accounts: Object.entries(of).map(([id, plan]) => ({ id, plan })) }) as unknown as ClaudePool;
  const here = { statuses: { a1: login("work@example.com"), gone: login("") }, pool: null };
  const there = (statuses: Record<string, object>, pool: ClaudePool | null = null) => ({ statuses, pool }) as never;

  it("is the one signed in as the same login, whatever it is called", () => {
    expect(sameLoginThere("a1", here, there(THERE.statuses))).toEqual({ account: "w7" });
  });

  it("is missing when that login is signed out there or isn't there", () => {
    const none = { account: null, missing: true };
    expect(sameLoginThere("a1", here, there({ w7: login("work@example.com", false) }))).toEqual(none);
    expect(sameLoginThere("a1", here, there({ w7: login("else@example.com") }))).toEqual(none);
    expect(sameLoginThere("a1", here, undefined)).toEqual(none);
  });

  it("isn't called missing when the login isn't known here", () => {
    expect(sameLoginThere("gone", here, there({ w7: login("") }))).toEqual({ account: null });
  });

  it("is the one on the same plan when an address is signed in for several organizations", () => {
    const both = there({ own: login("work@example.com"), team: login("work@example.com") }, plans({ own: "max", team: "team" }));
    expect(sameLoginThere("a1", { ...here, pool: plans({ a1: "team" }) }, both)).toEqual({ account: "team" });
    expect(sameLoginThere("a1", { ...here, pool: plans({ a1: "max" }) }, both)).toEqual({ account: "own" });
    const onlyTeam = there({ team: login("work@example.com") }, plans({ team: "team" }));
    expect(sameLoginThere("a1", { ...here, pool: plans({ a1: "max" }) }, onlyTeam)).toEqual({ account: null, missing: true });
  });

  it("is left to the person when it could be either of two", () => {
    const two = there({ x: login("work@example.com"), y: login("work@example.com") });
    expect(sameLoginThere("a1", here, two)).toEqual({ account: null, missing: false });
    const again = there({ x: login("work@example.com"), y: { ...login("work@example.com"), sameAs: "x" } });
    expect(sameLoginThere("a1", here, again)).toEqual({ account: "x" });
  });
});

describe("asking a connected computer", () => {
  it("is about the projects it has by the same name, and marks what it says as its own", async () => {
    answers(ANSWER);
    askAwayClaudeTabs(["web", "only-here"], "a1");
    expect(away()).toMatchObject({ slug: SLUG, name: "Studio", projectNames: [peer("web")], tabs: null, on: false });
    await vi.waitFor(() => expect(away().tabs).not.toBeNull());
    expect(h.peer).toHaveBeenCalledWith(SLUG, "project_claude_tabs", { projects: ["web"] });
    expect(away().account).toBe("w7");
    expect(away().tabs).toEqual([
      {
        projectName: peer("web"),
        selected: peer("web-4"),
        tabs: [{ id: peer("web-4"), from: "default" }],
        names: { [peer("web-4")]: "Fix login" },
      },
      {
        projectName: peer("web-1"),
        selected: null,
        tabs: [{ id: peer("s1"), from: "default", closed: true }],
        names: { [peer("s1")]: "Notes" },
      },
    ]);
  });

  it("drops an answer to a question that was called off, or asked anew about another", async () => {
    let late = (_tabs: unknown) => {};
    answers(new Promise((done) => (late = done)));
    askAwayClaudeTabs(["web"], "a1");
    answers([{ projectName: "api", selected: null, tabs: [{ id: "api-1", from: "w7" }] }]);
    useAppStore.setState({ projects: [{ name: "api" }, { name: peer("api") }, { name: peer("web") }] as ProjectInfo[] });
    askAwayClaudeTabs(["api"], "default");
    await vi.waitFor(() => expect(away().tabs).not.toBeNull());
    const asked = away();
    late(ANSWER);
    await new Promise((done) => setTimeout(done, 20));
    expect(away()).toEqual(asked);
    expect(away().account).toBe("default");

    answers(new Promise((done) => (late = done)));
    askAwayClaudeTabs(["api"], "default");
    forgetAwayClaudeTabs();
    late(ANSWER);
    await new Promise((done) => setTimeout(done, 20));
    expect(useAwayClaudeTabs.getState().away).toEqual([]);
  });

  it("asks none that doesn't have the project", () => {
    askAwayClaudeTabs(["only-here"], "a1");
    expect(useAwayClaudeTabs.getState().away).toEqual([]);
    expect(h.peer).not.toHaveBeenCalled();
  });

  it("says when its lpm is too old to tell, or why it didn't answer", async () => {
    answers(new Error("Command project_claude_tabs not found"));
    askAwayClaudeTabs(["web"], "a1");
    await vi.waitFor(() => expect(away().trouble).toBe("Needs a newer lpm"));
    answers(new Error("peer request timed out"));
    askAwayClaudeTabs(["web"], "a1");
    await vi.waitFor(() => expect(away().trouble).toBe("Studio took too long to answer."));
  });
});

describe("whether it changes along", () => {
  const AWAY = { slug: SLUG, name: "Studio", projectNames: [peer("web")], account: "w7", on: false, tabs: [{ projectName: peer("web"), selected: null, tabs: [{ id: peer("web-4"), from: "default" }] }] };

  it("is asked for, or comes with a tab there that moves", () => {
    expect(awayChanges(AWAY, ["t1"])).toBe(false);
    expect(awayChanges(AWAY, ["t1", peer("web-4")])).toBe(true);
    expect(awayChanges({ ...AWAY, on: true }, [])).toBe(true);
    expect(awayChanges({ ...AWAY, on: true, account: null }, [])).toBe(false);
  });

  it("is asked for by picking its account", () => {
    useAwayClaudeTabs.setState({ away: [{ ...AWAY, account: null, missing: true }] });
    pickAwayAccount(SLUG, "default");
    expect(away()).toMatchObject({ account: "default", missing: false, on: true });
    changeAwayToo(SLUG, false);
    expect(away().on).toBe(false);
  });
});

describe("moving its tabs", () => {
  beforeEach(async () => {
    answers(ANSWER);
    askAwayClaudeTabs(["web"], "a1");
    await vi.waitFor(() => expect(away().tabs).not.toBeNull());
  });
  const ids = [peer("web-4"), peer("s1")];

  it("sets the account there, then has it move them under its own names", async () => {
    await moveAwayClaudeTabs(away(), [...ids, "t1"], ["web"]);
    expect(h.choose).toHaveBeenCalledWith([peer("web")], { kind: "pin", id: "w7" });
    expect(h.peer).toHaveBeenLastCalledWith(SLUG, "move_project_claude_tabs", {
      projects: ["web"],
      ids: ["web-4", "s1"],
      account: "w7",
    });
    expect(h.toast.success).toHaveBeenCalledWith("2 tabs on Studio are moving to Work");
    expect(h.toast.error).not.toHaveBeenCalled();
  });

  it("moves one open here in its own view, so the tab follows", async () => {
    useProjectClaudeTabs.setState({ byProject: { [peer("web")]: { ids: [peer("web-4")], selected: null, working: [], waiting: [] } } });
    await moveAwayClaudeTabs(away(), ids, ["web"]);
    expect(h.move).toHaveBeenCalledWith([expect.objectContaining({ projectName: peer("web"), tabs: [{ id: peer("web-4"), from: "default" }] })], "w7");
    expect(h.peer).toHaveBeenLastCalledWith(SLUG, "move_project_claude_tabs", { projects: ["web"], ids: ["s1"], account: "w7" });
  });

  it("only sets the account when no tab is ticked", async () => {
    h.peer.mockClear();
    await moveAwayClaudeTabs(away(), [], ["web"]);
    expect(h.choose).toHaveBeenCalled();
    expect(h.peer).not.toHaveBeenCalled();
  });

  it("calls the main login by the name a pin gives it", async () => {
    pickAwayAccount(SLUG, "default");
    await moveAwayClaudeTabs(away(), [], ["web"]);
    expect(h.choose).toHaveBeenCalledWith([peer("web")], { kind: "pin", id: "" });
  });

  it("changes nothing when the person won't use that account, or it can't be set", async () => {
    h.peer.mockClear();
    h.ok.mockResolvedValue(false);
    await moveAwayClaudeTabs(away(), ids, ["web"]);
    expect(h.choose).not.toHaveBeenCalled();
    expect(h.ok).toHaveBeenCalledWith([peer("web")], "w7", "project");
    h.ok.mockResolvedValue(true);
    h.choose.mockResolvedValue([]);
    await moveAwayClaudeTabs(away(), ids, ["web"]);
    expect(h.peer).not.toHaveBeenCalled();
  });

  describe("of two projects", () => {
    const both = [
      ...ANSWER,
      { projectName: "api", selected: null, tabs: [{ id: "api-1", from: "default" }], names: {} },
      { projectName: "api-1", selected: null, own: true, tabs: [{ id: "s2", from: "default", closed: true }], names: {} },
    ];
    const all = [...ids, peer("api-1"), peer("s2")];

    beforeEach(async () => {
      useAppStore.setState({
        projects: [
          { name: "web" },
          { name: "api" },
          { name: peer("web") },
          { name: peer("web-1"), parentName: peer("web") },
          { name: peer("api") },
          { name: peer("api-1"), parentName: peer("api"), claudeAccount: "w7" },
        ] as ProjectInfo[],
      });
      answers(both);
      askAwayClaudeTabs(["web", "api"], "a1");
      await vi.waitFor(() => expect(away().tabs).toHaveLength(4));
    });

    // They were moved all the same, or reported as no longer there.
    it("leaves the tabs of one whose account couldn't be set there, its copies' included", async () => {
      h.choose.mockResolvedValue([peer("web")]);
      useProjectClaudeTabs.setState({ byProject: { [peer("api")]: { ids: [peer("api-1")], selected: null, working: [], waiting: [] } } });
      await moveAwayClaudeTabs(away(), all, ["web", "api"]);
      expect(h.move).toHaveBeenCalledWith([], "w7");
      expect(h.peer).toHaveBeenLastCalledWith(SLUG, "move_project_claude_tabs", { projects: ["web"], ids: ["web-4", "s1"], account: "w7" });
      expect(h.toast.error).not.toHaveBeenCalled();
    });

    it("changes only those that changed here", async () => {
      await moveAwayClaudeTabs(away(), all, ["web"]);
      expect(h.choose).toHaveBeenCalledWith([peer("web")], { kind: "pin", id: "w7" });
      expect(h.ok).toHaveBeenCalledWith([peer("web")], "w7", "project");
      expect(h.peer).toHaveBeenLastCalledWith(SLUG, "move_project_claude_tabs", { projects: ["web"], ids: ["web-4", "s1"], account: "w7" });
      h.choose.mockClear();
      await moveAwayClaudeTabs(away(), all, []);
      expect(h.choose).not.toHaveBeenCalled();
    });
  });

  it("asks about an account an organization may pay for on behalf of a copy with its own setting too", async () => {
    useAwayClaudeTabs.setState({ away: [{ ...away(), tabs: away().tabs!.map((p, i) => ({ ...p, own: i === 1 })) }] });
    await moveAwayClaudeTabs(away(), ids, ["web"]);
    expect(h.ok).toHaveBeenCalledWith([peer("web"), peer("web-1")], "w7", "project");
    await moveAwayClaudeTabs(away(), [peer("web-4")], ["web"]);
    expect(h.ok).toHaveBeenLastCalledWith([peer("web")], "w7", "project");
  });

  it("says which stayed behind, and why", async () => {
    answers(ANSWER, { found: 2, failed: ["disk full"] });
    await moveAwayClaudeTabs(away(), ids, ["web"]);
    expect(h.toast.success).toHaveBeenCalledWith("1 tab on Studio is moving to Work");
    expect(h.toast.error).toHaveBeenCalledWith("Couldn't move 1 tab on Studio to Work: disk full");
  });

  it("says which were gone by then, were it all of them", async () => {
    answers(ANSWER, { found: 0, failed: [] });
    await moveAwayClaudeTabs(away(), ids, ["web"]);
    expect(h.toast.success).not.toHaveBeenCalled();
    expect(h.toast.error).toHaveBeenCalledWith("2 tabs on Studio are no longer there");
  });

  it("doesn't claim they stayed when the answer was lost on the way", async () => {
    answers(ANSWER, new Error("peer request timed out"));
    await moveAwayClaudeTabs(away(), ids, ["web"]);
    expect(h.toast.error).toHaveBeenLastCalledWith("Studio didn't say whether its tabs moved to Work", {
      description: "Studio took too long to answer.",
    });
    answers(ANSWER, new Error("unknown Claude account: w7"));
    await moveAwayClaudeTabs(away(), ids, ["web"]);
    expect(h.toast.error).toHaveBeenLastCalledWith("Couldn't move the tabs on Studio to Work: Unknown Claude account: w7.");
  });
});
