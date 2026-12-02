import { describe, expect, it, vi } from "vitest";

const saved = vi.hoisted(() => ({
  tabs: [] as Record<string, unknown>[],
}));
vi.mock("./terminals", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./terminals")>()),
  getProjectTerminals: () => ({ detailView: "terminal", panes: { kind: "leaf", tabs: saved.tabs } }),
}));

import type { SidebarAgentRow } from "./sidebarAgents";
import { foldAgentRows, pinnedAgentTabsOf, withPinnedTabs, type PinnedAgentTab } from "./sidebarPinnedAgents";
import { sidebarAgentRows } from "./sidebarSeenAgents";
import type { TerminalTargetInfo } from "./store/terminalTargets";
import type { StatusEntry } from "./types";

const row = (over: Partial<SidebarAgentRow>): SidebarAgentRow => ({
  key: "claude_code_a",
  state: "working",
  title: "Fix auth",
  provider: "Claude Code",
  terminalId: "t-1",
  since: 1_000,
  shared: [],
  holdsError: false,
  keys: ["claude_code_a"],
  ...over,
});

const tab = (over: Partial<PinnedAgentTab>): PinnedAgentTab => ({
  id: "t-2",
  key: "h-2",
  title: "Review",
  cli: "codex",
  ended: false,
  ...over,
});

const live = { live: true, keep: true };

describe("withPinnedTabs", () => {
  it("adds a row for a pinned tab with nothing to report", () => {
    const rows = withPinnedTabs([row({})], { ...live, tabs: [tab({})] });
    expect(rows.map((r) => [r.title, r.state, r.pinned, r.quiet])).toEqual([
      ["Fix auth", "working", false, undefined],
      ["Review", "idle", true, "idle"],
    ]);
    expect(rows[1]).toMatchObject({ key: "pinned:h-2", provider: "Codex", terminalId: "t-2", keys: [] });
  });

  it("marks a pinned tab's own row instead of adding a second one", () => {
    const [done] = withPinnedTabs([row({ terminalId: "t-2", state: "done" })], { ...live, tabs: [tab({})] });
    expect(done).toMatchObject({ state: "done", pinned: true });
    expect(done.quiet).toBeUndefined();
  });

  it("calls an idle pinned row quiet, and says when its agent was quit", () => {
    const [idle] = withPinnedTabs([row({ terminalId: "t-2", state: "idle" })], { ...live, tabs: [tab({})] });
    const [quit] = withPinnedTabs([], { ...live, tabs: [tab({ ended: true })] });
    expect(idle.quiet).toBe("idle");
    expect(quit.quiet).toBe("ended");
  });

  it("lists a closed project's pins as not started, matched to its rows by name", () => {
    const rows = withPinnedTabs([row({ title: "Review", terminalId: "old-id", state: "done" })], {
      live: false,
      keep: true,
      tabs: [tab({ id: null }), tab({ id: null, key: "h-3", title: "Docs", cli: "claude" })],
    });
    expect(rows.map((r) => [r.title, r.quiet, r.pinned])).toEqual([
      ["Review", undefined, undefined],
      ["Docs", "closed", true],
    ]);
  });

  it("only marks pins when the setting is off", () => {
    const rows = withPinnedTabs([row({ terminalId: "t-2", state: "idle" })], {
      live: true,
      keep: false,
      tabs: [tab({}), tab({ id: "t-3", key: "h-3" })],
    });
    expect(rows.map((r) => [r.pinned, r.quiet])).toEqual([[true, undefined]]);
  });

  it("leaves pins unknown for a project that isn't open", () => {
    const [only] = withPinnedTabs([row({})], { live: false, keep: true, tabs: [] });
    expect(only.pinned).toBeUndefined();
  });
});

describe("sidebarAgentRows with pins", () => {
  const status = (key: string, paneID: string, value: string): StatusEntry =>
    ({ key, paneID, value, priority: 0, timestamp: 1 });

  it("lists a quiet pinned tab in its tab's place", () => {
    const rows = sidebarAgentRows(
      { statusEntries: [status("claude_code_a", "t-1", "Running"), status("claude_code_c", "t-3", "Done")] },
      2_000,
      { "t-1": "Fix auth", "t-2": "Review", "t-3": "Docs" },
      undefined,
      undefined,
      { ...live, tabs: [tab({})] },
    );
    expect(rows.map((r) => r.title)).toEqual(["Fix auth", "Review", "Docs"]);
  });
});

describe("foldAgentRows", () => {
  const pinned = row({ key: "p", pinned: true, state: "idle", quiet: "idle" });
  const other = row({ key: "o", pinned: false });

  it("keeps the pinned rows and hides the rest", () => {
    expect(foldAgentRows([pinned, other], true, true)).toMatchObject({
      canExpand: true,
      expanded: false,
      listed: [pinned],
      showsAll: false,
    });
    expect(foldAgentRows([pinned, other], false, true)).toMatchObject({ expanded: true, listed: [pinned, other], showsAll: true });
  });

  it("hides every row with the setting off", () => {
    expect(foldAgentRows([pinned, other], true, false).listed).toEqual([]);
  });

  it("has nothing to fold when every row is a kept pin", () => {
    expect(foldAgentRows([pinned], true, true)).toMatchObject({ canExpand: false, listed: [pinned], showsAll: true });
    expect(foldAgentRows([pinned], true, false).canExpand).toBe(true);
  });

  it("gives the same rows the same folded list", () => {
    const rows = [pinned, other];
    expect(foldAgentRows(rows, true, true).listed).toBe(foldAgentRows(rows, true, true).listed);
  });
});

describe("pinnedAgentTabsOf", () => {
  const target = (over: Partial<TerminalTargetInfo>): TerminalTargetInfo => ({
    id: "t-1",
    label: "Fix auth",
    emoji: "",
    historyKey: "h-1",
    agent: "claude",
    pinned: true,
    ...over,
  });

  it("takes an open project's pinned agent tabs", () => {
    expect(
      pinnedAgentTabsOf("web", [
        target({}),
        target({ id: "t-2", agent: "" }),
        target({ id: "t-3", pinned: false }),
        target({ id: "t-4", historyKey: "h-4", label: "Codex", agent: "codex", ended: true }),
      ]),
    ).toEqual({
      live: true,
      tabs: [
        { id: "t-1", key: "h-1", title: "Fix auth", cli: "claude", ended: false },
        { id: "t-4", key: "h-4", title: "Codex", cli: "codex", ended: true },
      ],
    });
  });

  it("reads a project this window hasn't opened from its saved tabs", () => {
    saved.tabs = [
      { label: "Claude Code", sessionTitle: "Fix login", historyKey: "h-1", startCmd: "claude", pinned: true },
      { label: "zsh", pinned: true },
      { label: "Codex", startCmd: "codex", historyKey: "h-3" },
      { label: "Codex", startCmd: "codex --yolo", historyKey: "h-4", pinned: true, agentEnded: true },
    ];
    expect(pinnedAgentTabsOf("web", undefined)).toEqual({
      live: false,
      tabs: [
        { id: null, key: "h-1", title: "Fix login", cli: "claude", ended: false },
        { id: null, key: "h-4", title: "Codex", cli: "codex", ended: true },
      ],
    });
  });
});
