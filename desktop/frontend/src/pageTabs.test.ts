// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ adopt: vi.fn(async (_id: string) => true), start: vi.fn() }));
vi.mock("../bridge/commands", () => ({
  AdoptTerminal: h.adopt,
  StartTerminal: h.start,
  StartTerminalForRestore: h.start,
  StartTerminalWithCwdEnv: h.start,
  TerminalExists: vi.fn(async () => false),
  ListProjectTerminals: vi.fn(async () => []),
}));

import { reifyTreeWithFreshPtys, treeToPersisted } from "./hooks/terminals/persistedTree";
import { browserTabIds, countPageTabs, forgetAllPageTabs, forgetPageTabs, rememberPageTabs, withPageTabs } from "./pageTabs";
import { makeApp, makeBrowser, makeFiles, makePaneLeaf, makeTerminal, type PaneNode } from "./paneTree";

// What a reload leaves: the saved tree as it is on disk, and the noted tabs.
async function reload(tree: PaneNode): Promise<PaneNode | null> {
  rememberPageTabs("shop", tree);
  const onDisk = JSON.parse(JSON.stringify(treeToPersisted(tree)));
  return reifyTreeWithFreshPtys(withPageTabs("shop", onDisk)!, "shop", []);
}

// A tree's tabs and selection, without the pane ids, which a restore mints anew.
function shape(node: PaneNode | null): unknown {
  if (!node) return null;
  if (node.kind === "split") return { direction: node.direction, ratio: node.ratio, a: shape(node.a), b: shape(node.b) };
  return { tabs: node.tabs.map((t) => t.id), active: node.activeTabIdx };
}

const app = makeApp("app-1", { actionName: "sales", label: "Sales", emoji: "📈", color: "green" });

beforeEach(() => {
  sessionStorage.clear();
  h.adopt.mockReset().mockResolvedValue(true);
  h.start.mockReset().mockRejectedValue(new Error("no shell"));
});

describe("page tabs over a reload", () => {
  it("puts them back among the terminals, with the same one selected", async () => {
    const tree = makePaneLeaf(
      "pane-1",
      [makeFiles("files-1"), makeTerminal("shop-1", "A"), makeBrowser("browser-1"), makeTerminal("shop-2", "B"), app],
      2,
    );
    const back = await reload(tree);
    expect(shape(back)).toEqual(shape(tree));
    expect(back?.kind === "leaf" && back.tabs[4]).toEqual(app);
    expect(h.start).not.toHaveBeenCalled();
  });

  it("brings back a pane that held nothing else, in its split", async () => {
    const tree: PaneNode = {
      kind: "split",
      direction: "row",
      ratio: 0.3,
      a: makePaneLeaf("pane-1", [makeTerminal("shop-1", "A")]),
      b: {
        kind: "split",
        direction: "col",
        ratio: 0.6,
        a: makePaneLeaf("pane-2", [makeBrowser("browser-1")]),
        b: makePaneLeaf("pane-3", [makeTerminal("shop-2", "B"), makeBrowser("browser-2")], 1),
      },
    };
    expect(shape(await reload(tree))).toEqual(shape(tree));
  });

  it("brings them back to a project with no terminals", async () => {
    const tree = makePaneLeaf("pane-1", [makeBrowser("browser-1"), makeBrowser("browser-2")], 1);
    expect(shape(await reload(tree))).toEqual(shape(tree));
  });

  it("keeps the selected one selected when a terminal before it can't come back", async () => {
    h.adopt.mockImplementation(async (id) => id !== "shop-1");
    const tree = makePaneLeaf("pane-1", [makeTerminal("shop-1", "A"), makeTerminal("shop-2", "B"), makeBrowser("browser-1")], 2);
    expect(shape(await reload(tree))).toEqual({ tabs: ["shop-2", "browser-1"], active: 1 });
  });

  it("keeps them when the saved tree has changed shape or is gone", () => {
    rememberPageTabs("shop", {
      kind: "split",
      direction: "row",
      ratio: 0.5,
      a: makePaneLeaf("pane-1", [makeTerminal("shop-1", "A")]),
      b: makePaneLeaf("pane-2", [makeBrowser("browser-1")]),
    });
    const tab = expect.objectContaining({ page: makeBrowser("browser-1") });
    const leaf = { kind: "leaf", activeTabIdx: 0, tabs: [{ label: "A" }] };
    expect(withPageTabs("shop", leaf)?.tabs).toEqual([tab, { label: "A" }]);
    expect(withPageTabs("shop", null)?.tabs).toEqual([tab]);
  });

  it("leaves a project that had none as it was", () => {
    const saved = { kind: "leaf", activeTabIdx: 0, tabs: [{ label: "A" }] };
    rememberPageTabs("shop", makePaneLeaf("pane-1", [makeTerminal("shop-1", "A")]));
    expect(withPageTabs("shop", saved)).toBe(saved);
    expect(withPageTabs("shop", null)).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it("never writes them to disk", () => {
    const tree = makePaneLeaf("pane-1", [makeTerminal("shop-1", "A"), makeBrowser("browser-1"), app], 1);
    expect(JSON.stringify(treeToPersisted(tree))).not.toMatch(/browser-1|app-1/);
  });

  it("counts them and lists the browser tabs, for one project or all", () => {
    rememberPageTabs("shop", makePaneLeaf("pane-1", [makeBrowser("browser-1"), app]));
    rememberPageTabs("docs", makePaneLeaf("pane-1", [makeBrowser("browser-2")]));
    sessionStorage.setItem("lpm.livePtys.shop", '["shop-1"]');
    expect(countPageTabs("shop")).toBe(2);
    expect(browserTabIds("shop")).toEqual(["browser-1"]);
    expect(browserTabIds().sort()).toEqual(["browser-1", "browser-2"]);

    forgetPageTabs("shop");
    expect(browserTabIds()).toEqual(["browser-2"]);
    forgetAllPageTabs();
    expect(browserTabIds()).toEqual([]);
    expect(sessionStorage.getItem("lpm.livePtys.shop")).toBe('["shop-1"]');
  });

  it("takes unreadable notes for none", () => {
    sessionStorage.setItem("lpm.pageTabs.shop", "{");
    expect(countPageTabs("shop")).toBe(0);
    expect(withPageTabs("shop", null)).toBeNull();
  });
});
