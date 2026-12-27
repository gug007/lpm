import { describe, expect, it } from "vitest";
import { landingIndex, pinnedFirst, savedPinnedFirst, withPinnedFirst } from "./pinnedTabs";
import { makePaneLeaf, makeTerminal, type PaneLeaf, type PaneNode } from "./paneTree";

const tab = (id: string, pinned = false) => makeTerminal(id, id, { pinned });
const ids = (node: PaneNode) => (node as PaneLeaf).tabs.map((t) => t.id);

describe("pinnedFirst", () => {
  it("moves a newly pinned tab to the end of the pinned group", () => {
    expect(pinnedFirst([tab("a", true), tab("b"), tab("c", true)]).map((t) => t.id)).toEqual(["a", "c", "b"]);
  });

  it("moves an unpinned tab to the start of the rest", () => {
    expect(pinnedFirst([tab("a"), tab("b", true), tab("c")]).map((t) => t.id)).toEqual(["b", "a", "c"]);
  });

  it("hands back tabs already in order as they are", () => {
    const tabs = [tab("a", true), tab("b", true), tab("c")];
    expect(pinnedFirst(tabs)).toBe(tabs);
  });
});

describe("withPinnedFirst", () => {
  it("keeps the tab in front in front, in the pane that changed only", () => {
    const left = makePaneLeaf("left", [tab("a"), tab("b"), tab("c", true)], 1);
    const right = makePaneLeaf("right", [tab("d")]);
    const tree: PaneNode = { kind: "split", direction: "row", ratio: 0.5, a: left, b: right };
    const next = withPinnedFirst(tree) as Extract<PaneNode, { kind: "split" }>;
    expect(ids(next.a)).toEqual(["c", "a", "b"]);
    expect((next.a as PaneLeaf).activeTabIdx).toBe(2);
    expect(next.b).toBe(right);
    expect(withPinnedFirst(next)).toBe(next);
  });
});

it("puts a saved tree from before in order, pages included", () => {
  const saved = savedPinnedFirst({
    kind: "leaf",
    activeTabIdx: 0,
    tabs: [{ label: "Terminal 1" }, { label: "Files", page: { id: "files-1", label: "Files", kind: "files", pinned: true } }],
  });
  expect(saved.tabs!.map((t) => t.label)).toEqual(["Files", "Terminal 1"]);
  expect(saved.activeTabIdx).toBe(1);
});

it("lands a dropped tab in its own group", () => {
  const tabs = [tab("a", true), tab("b", true), tab("c")];
  expect(landingIndex(tabs, false, 0)).toBe(2);
  expect(landingIndex(tabs, false, 3)).toBe(3);
  expect(landingIndex(tabs, true, 3)).toBe(2);
  expect(landingIndex(tabs, true, 1)).toBe(1);
});
