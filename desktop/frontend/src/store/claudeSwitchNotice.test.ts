import { beforeEach, describe, expect, it, vi } from "vitest";

const hooks = vi.hoisted(() => ({
  toast: vi.fn(),
  events: new Map<string, (...args: unknown[]) => void>(),
  tabAccount: vi.fn(),
  setChoice: vi.fn(),
  moves: vi.fn(),
  saved: {} as Record<string, unknown[]>,
}));

vi.mock("../notifications/toast", () => ({ toast: Object.assign(hooks.toast, { error: vi.fn() }) }));
vi.mock("../../bridge/commands", () => ({ TerminalClaudeAccount: hooks.tabAccount }));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: (name: string, cb: () => void) => {
    hooks.events.set(name, cb);
    return () => {};
  },
}));
vi.mock("../peer/route", () => ({
  watchConnectedPeers: () => () => {},
  subscribeEveryPeer: (name: string, cb: () => void) => {
    hooks.events.set(`peer ${name}`, cb);
    return () => {};
  },
}));
vi.mock("./claudeAccountPin", () => ({ setClaudeAccountChoice: hooks.setChoice }));
vi.mock("../mirror", () => ({ IS_MIRROR_WINDOW: false }));
vi.mock("./savedClaudeTabs", () => ({
  savedClaudeTabs: async (projectName: string) => ({ projectName, tabs: hooks.saved[projectName] ?? [], selected: null }),
  moveSavedClaudeTabs: async () => ({ moved: 0, failed: [] }),
  saySavedTabsMoved: vi.fn(),
}));
vi.mock("./claudeTabMoves", () => ({ requestClaudeTabMoves: hooks.moves }));

import type { ProjectInfo } from "../types";
import { useAccountsStore } from "./accounts";
import { useAppStore } from "./app";
import { answerTabAccountQuestion, useTabAccountQuestion } from "./claudeAccountPick";
import { useClaudePoolStore, type ClaudePool, type Switched } from "./claudePool";
import { announceSwitch } from "./claudeSwitchNotice";
import { useMachineClaudeStore } from "./machineClaude";
import { useProjectClaudeTabs } from "./projectClaudeTabs";

const SLUG = "abcdef12";
const accounts = [{ id: "work", label: "Work" }];
const pool = {
  accounts: [],
  active: true,
  pools: [{ key: "__main__", project: null, members: ["default", "work"], current: "work", pick: null }],
} as unknown as ClaudePool;
const switched = (skipped: Switched["pick"]["skipped"] = []): Switched => ({
  key: "__main__",
  project: null,
  from: "default",
  to: "work",
  pick: { id: "work", kind: "first", skipped },
});
const tabs = (...ids: string[]) => ({ ids, selected: ids[0] ?? null, working: [], waiting: [] });
const shown = () => hooks.toast.mock.calls.at(-1)!;

beforeEach(() => {
  vi.clearAllMocks();
  hooks.saved = {};
  hooks.tabAccount.mockImplementation(async (id: string) => (id.startsWith("old") ? "default" : "work"));
  useAppStore.setState({
    projects: [{ name: "web" }, { name: "api", claudeAccount: "" }, { name: `peer-${SLUG}-web` }] as ProjectInfo[],
  });
  useAccountsStore.setState({ accounts });
  useClaudePoolStore.setState({ pool });
  useMachineClaudeStore.setState({ machines: { [SLUG]: { accounts, statuses: {}, usage: {}, pool } }, aliases: { [SLUG]: "Studio" } });
  useProjectClaudeTabs.setState({ byProject: {} });
  useTabAccountQuestion.setState({ question: null });
});

describe("announceSwitch", () => {
  it("says where and why, and goes by itself with no tab left behind", async () => {
    useProjectClaudeTabs.setState({ byProject: { web: tabs("new1") } });
    await announceSwitch(switched([{ id: "default", skip: { kind: "near", window: "fiveHour", percent: 91, resetsAt: 0 } }]), null);
    const [title, options] = shown();
    expect(title).toBe("New Claude sessions now use Work");
    expect(options.description).toContain("91%");
    expect(options).not.toHaveProperty("action");
    expect(options.duration).toBeUndefined();
  });

  it("counts only running tabs, but lists those of a project that isn't open with them", async () => {
    hooks.saved = { shop: [{ id: "s1", from: "default", closed: true }] };
    useAppStore.setState({ projects: [{ name: "web" }, { name: "shop" }] as ProjectInfo[] });
    await announceSwitch(switched(), null);
    expect(shown()[1]).not.toHaveProperty("action");

    useProjectClaudeTabs.setState({ byProject: { web: tabs("old1") } });
    await announceSwitch(switched(), null);
    expect(shown()[1].description).toContain("1 open tab still uses Main login.");
    shown()[1].action.onClick();
    await vi.waitFor(() => expect(useTabAccountQuestion.getState().question).not.toBeNull());
    expect(useTabAccountQuestion.getState().question!.asked.map((p) => p.projectName)).toEqual(["web", "shop"]);
  });

  it("offers the tabs still on the account left, in the projects it switched", async () => {
    useProjectClaudeTabs.setState({ byProject: { web: tabs("old1", "new1", "old2"), api: tabs("old3") } });
    await announceSwitch(switched(), null);
    const [, options] = shown();
    expect(options.description).toBe("Work is first in the list and has room. 2 open tabs still use Main login.");
    expect(options.duration).toBe(Infinity);
    expect(options.cancel.label).toBe("Leave it");

    options.action.onClick();
    await vi.waitFor(() => expect(useTabAccountQuestion.getState().question).not.toBeNull());
    const question = useTabAccountQuestion.getState().question!;
    expect(question.asked.map((p) => [p.projectName, p.tabs.map((t) => t.id)])).toEqual([["web", ["old1", "old2"]]]);
    await answerTabAccountQuestion(["old1"]);
    expect(hooks.setChoice).not.toHaveBeenCalled();
    expect(hooks.moves.mock.calls).toEqual([["web", ["old1"], "work"]]);
  });

  it("asks nothing once the tabs are gone", async () => {
    useProjectClaudeTabs.setState({ byProject: { web: tabs("old1") } });
    await announceSwitch(switched(), null);
    useProjectClaudeTabs.setState({ byProject: {} });
    shown()[1].action.onClick();
    await vi.waitFor(() => expect(shown()[0]).toBe("No open tab uses Main login now"));
    expect(useTabAccountQuestion.getState().question).toBeNull();
  });

  it("speaks for a connected computer and its tabs alone", async () => {
    useProjectClaudeTabs.setState({ byProject: { web: tabs("old1"), [`peer-${SLUG}-web`]: tabs("old2") } });
    hooks.events.get("peer claude-account-switched")!(SLUG, switched());
    await vi.waitFor(() => expect(hooks.toast).toHaveBeenCalled());
    expect(shown()[0]).toBe("New Claude sessions on Studio now use Work");
    expect(shown()[1].description).toContain("1 open tab still uses Main login.");
  });
});
