import { describe, it, expect } from "vitest";
import {
  ALL_SERVICES,
  adjacentPaneHeaderItem,
  applyManualTerminalRename,
  clearManualTerminalTitle,
  findTerminalLocation,
  paneHeaderItems,
  servicesPaneId,
  terminalDisplayLabel,
  filesTabLabel,
  makeFiles,
  otherClosableTabs,
  terminalOriginLabel,
  forkLabel,
  type PaneLeaf,
  type PaneNode,
  type PaneHeaderItem,
} from "./paneTree";

function leaf(tabCount: number, active: Partial<PaneLeaf> = {}): PaneLeaf {
  return {
    kind: "leaf",
    id: "pane",
    tabs: Array.from({ length: tabCount }, (_, i) => ({ id: `t${i}`, label: `t${i}` })),
    activeTabIdx: 0,
    ...active,
  };
}

function next(pane: PaneLeaf, services: string[], delta: 1 | -1): PaneHeaderItem | null {
  return adjacentPaneHeaderItem(pane, services, delta);
}

describe("paneHeaderItems", () => {
  it("lists services then tabs, with no All aggregate for a single service", () => {
    expect(paneHeaderItems(leaf(2), ["web"])).toEqual([
      { kind: "service", name: "web" },
      { kind: "tab", idx: 0 },
      { kind: "tab", idx: 1 },
    ]);
  });

  it("prepends the All aggregate when there is more than one service", () => {
    expect(paneHeaderItems(leaf(1), ["web", "api"])).toEqual([
      { kind: "service", name: ALL_SERVICES },
      { kind: "service", name: "web" },
      { kind: "service", name: "api" },
      { kind: "tab", idx: 0 },
    ]);
  });

  it("puts the pinned tabs between the services and the other tabs", () => {
    const pane = leaf(2);
    pane.tabs[0] = { ...pane.tabs[0], pinned: true };
    expect(paneHeaderItems(pane, ["web"])).toEqual([
      { kind: "service", name: "web" },
      { kind: "tab", idx: 0 },
      { kind: "tab", idx: 1 },
    ]);
  });
});

describe("adjacentPaneHeaderItem", () => {
  it("returns null when fewer than two entries are selectable", () => {
    expect(next(leaf(1), [], 1)).toBeNull();
    expect(next(leaf(0), ["web"], 1)).toBeNull();
  });

  it("cycles forward and backward across tabs", () => {
    const pane = leaf(3, { activeTabIdx: 1 });
    expect(next(pane, [], 1)).toEqual({ kind: "tab", idx: 2 });
    expect(next(pane, [], -1)).toEqual({ kind: "tab", idx: 0 });
  });

  it("wraps around both ends", () => {
    expect(next(leaf(3, { activeTabIdx: 2 }), [], 1)).toEqual({ kind: "tab", idx: 0 });
    expect(next(leaf(3, { activeTabIdx: 0 }), [], -1)).toEqual({ kind: "tab", idx: 2 });
  });

  it("steps from a service into the first tab and back", () => {
    const pane = leaf(2, { activeServiceName: "web" });
    expect(next(pane, ["web"], 1)).toEqual({ kind: "tab", idx: 0 });
    expect(next(pane, ["web"], -1)).toEqual({ kind: "tab", idx: 1 });
  });

  it("moves from the first tab back into the last service", () => {
    const pane = leaf(2, { activeTabIdx: 0 });
    expect(next(pane, ["web", "api"], -1)).toEqual({ kind: "service", name: "api" });
  });

  it("navigates the All aggregate as the first entry", () => {
    const pane = leaf(1, { activeServiceName: ALL_SERVICES });
    expect(next(pane, ["web", "api"], 1)).toEqual({ kind: "service", name: "web" });
    expect(next(pane, ["web", "api"], -1)).toEqual({ kind: "tab", idx: 0 });
  });

  it("treats a stale active service name as the active tab", () => {
    const pane = leaf(2, { activeServiceName: "gone", activeTabIdx: 1 });
    expect(next(pane, ["web"], 1)).toEqual({ kind: "service", name: "web" });
    expect(next(pane, ["web"], -1)).toEqual({ kind: "tab", idx: 0 });
  });
});

describe("findTerminalLocation", () => {
  function pane(id: string, terminalIds: string[]): PaneLeaf {
    return {
      kind: "leaf",
      id,
      tabs: terminalIds.map((tid) => ({ id: tid, label: tid })),
      activeTabIdx: 0,
    };
  }

  const tree: PaneNode = {
    kind: "split",
    direction: "row",
    ratio: 0.5,
    a: pane("pane-1", ["a0"]),
    b: {
      kind: "split",
      direction: "col",
      ratio: 0.5,
      a: pane("pane-2", ["b0", "b1", "b2"]),
      b: pane("pane-3", ["c0"]),
    },
  };

  it("finds a terminal nested deep in the tree", () => {
    expect(findTerminalLocation(tree, "c0")).toEqual({ paneId: "pane-3", tabIdx: 0 });
  });

  it("reports the tab index within its pane", () => {
    expect(findTerminalLocation(tree, "b2")).toEqual({ paneId: "pane-2", tabIdx: 2 });
  });

  it("finds a terminal in a single-leaf tree", () => {
    expect(findTerminalLocation(pane("solo", ["x", "y"]), "y")).toEqual({
      paneId: "solo",
      tabIdx: 1,
    });
  });

  it("returns null when no pane holds the terminal", () => {
    expect(findTerminalLocation(tree, "missing")).toBeNull();
  });
});

describe("applyManualTerminalRename", () => {
  const titled = {
    id: "t0",
    label: "Codex",
    sessionTitle: "Fix terminal links",
    sessionTitleId: "session-1",
    sessionTitleSource: "vendor" as const,
  };

  it("keeps following the conversation when the prefilled title is resubmitted", () => {
    const same = applyManualTerminalRename(titled, "Fix terminal links");
    expect(same.sessionTitleSource).toBe("vendor");
    expect(same.sessionTitle).toBe("Fix terminal links");
    expect(same.label).toBe("Codex");
  });

  it("still applies an emoji-only edit without freezing the title", () => {
    const emojied = applyManualTerminalRename(titled, "Fix terminal links", "🚀");
    expect(emojied.emoji).toBe("🚀");
    expect(emojied.sessionTitleSource).toBe("vendor");
  });

  it("takes over the label for a real rename", () => {
    const renamed = applyManualTerminalRename(titled, "Mine");
    expect(renamed.label).toBe("Mine");
    expect(renamed.sessionTitle).toBeUndefined();
    expect(renamed.sessionTitleId).toBeUndefined();
    expect(renamed.sessionTitleSource).toBe("manual");
  });
});

describe("terminalOriginLabel", () => {
  const launched = {
    id: "t0",
    label: "Ultracode",
    actionName: "ultracode",
  };

  it("names the action once a conversation title replaces its label", () => {
    expect(
      terminalOriginLabel({ ...launched, sessionTitle: "Investigate flaky test" }),
    ).toBe("Ultracode");
  });

  it("stays quiet while the tab still shows the name it launched under", () => {
    expect(terminalOriginLabel(launched)).toBeUndefined();
  });

  it("falls back to the action once a rename overwrites the launch label", () => {
    const renamed = applyManualTerminalRename(
      { ...launched, sessionTitle: "Investigate flaky test", sessionTitleSource: "vendor" },
      "Mine",
    );
    expect(terminalOriginLabel(renamed)).toBe("ultracode");
  });

  it("stays quiet when a rename reuses the action's own name", () => {
    const renamed = applyManualTerminalRename(
      { ...launched, sessionTitle: "Investigate flaky test", sessionTitleSource: "vendor" },
      "ultracode",
    );
    expect(terminalOriginLabel(renamed)).toBeUndefined();
  });

  it("stays quiet for a plain terminal, whose original name says nothing", () => {
    expect(
      terminalOriginLabel({ id: "t1", label: "Terminal 3", sessionTitle: "Ship it" }),
    ).toBeUndefined();
  });
});

describe("clearManualTerminalTitle", () => {
  it("re-enables conversation titles and keeps the label as the fallback", () => {
    const manual = clearManualTerminalTitle({
      id: "t0",
      label: "Mine",
      sessionTitleSource: "manual",
    });
    expect(manual.sessionTitleSource).toBeUndefined();
    expect(terminalDisplayLabel(manual)).toBe("Mine");
  });

  it("leaves a tab that never was renamed untouched", () => {
    const tab = { id: "t0", label: "Codex", sessionTitle: "Ship it" };
    expect(clearManualTerminalTitle(tab)).toBe(tab);
  });
});

describe("filesTabLabel", () => {
  it("names the tab after the view it shows", () => {
    const tab = makeFiles("f1");
    expect(filesTabLabel(tab, false)).toBe("Files");
    expect(filesTabLabel(tab, true)).toBe("Changes");
  });

  it("keeps a name the user gave the tab", () => {
    const renamed = applyManualTerminalRename(makeFiles("f1"), "Mine");
    expect(filesTabLabel(renamed, true)).toBe("Mine");
  });
});

describe("forked tabs", () => {
  const fork = { label: "Claude", at: 1 };

  it("names a fork after its source, once", () => {
    expect(forkLabel("Claude")).toBe("Claude · fork");
    expect(forkLabel("Claude · fork")).toBe("Claude · fork");
    expect(forkLabel("Claude · fork 2")).toBe("Claude · fork");
    expect(forkLabel("Claude · fork 2", 3)).toBe("Claude · fork 3");
  });

  it("keeps reading as a fork once the conversation title takes over", () => {
    const tab = { id: "t", label: "Claude · fork", sessionTitle: "Regenerate the API docs", forkOf: fork };
    expect(terminalDisplayLabel(tab)).toBe("Regenerate the API docs · fork");
    expect(terminalDisplayLabel({ ...tab, sessionTitle: undefined })).toBe("Claude · fork");
    expect(terminalDisplayLabel({ ...tab, forkOf: { ...fork, n: 2 } })).toBe("Regenerate the API docs · fork 2");
  });

  it("shows the user's own name as typed", () => {
    const tab = { id: "t", label: "Experiment", sessionTitle: "Regenerate", sessionTitleSource: "manual" as const, forkOf: fork };
    expect(terminalDisplayLabel(tab)).toBe("Experiment");
  });

  it("names the action a forked action tab came from without the mark", () => {
    const tab = { id: "t", label: "Claude · fork", actionName: "claude", sessionTitle: "Regenerate", forkOf: fork };
    expect(terminalOriginLabel(tab)).toBe("Claude");
  });
});

describe("servicesPaneId", () => {
  const pair = (right: Partial<PaneLeaf> = {}): PaneNode => ({
    kind: "split",
    direction: "row",
    ratio: 0.5,
    a: leaf(1, { id: "left" }),
    b: leaf(1, { id: "right", ...right }),
  });

  it("is the first pane, unless another is set to hold the services", () => {
    expect(servicesPaneId(pair())).toBe("left");
    expect(servicesPaneId(pair({ holdsServices: true }))).toBe("right");
  });
});

describe("otherClosableTabs", () => {
  const tabs = leaf(5).tabs.map((t, i) => (i < 2 ? { ...t, pinned: true } : t));
  const ids = (keptId: string, reach?: "others" | "right") => otherClosableTabs(tabs, keptId, reach).map((t) => t.id);

  it("leaves pinned tabs out of both", () => {
    expect(ids("t3")).toEqual(["t2", "t4"]);
    expect(ids("t3", "right")).toEqual(["t4"]);
    expect(ids("t4", "right")).toEqual([]);
  });

  it("counts every other tab as right of a pinned one", () => {
    expect(ids("t1", "right")).toEqual(["t2", "t3", "t4"]);
    expect(ids("t0", "right")).toEqual(["t2", "t3", "t4"]);
  });
});
