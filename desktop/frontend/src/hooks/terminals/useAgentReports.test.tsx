// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const status = vi.hoisted(() => ({
  entries: [] as { paneID?: string }[] | null,
  changed: null as null | (() => void),
}));
vi.mock("../../mirror", () => ({ IS_MIRROR_WINDOW: false }));
vi.mock("../../projectStatusEntries", () => ({
  knownStatusEntries: () => status.entries,
  onStatusEntriesChange: (run: () => void) => {
    status.changed = run;
    return () => {
      status.changed = null;
    };
  },
}));

import { collectTerminals, makePaneLeaf, makeTerminal, type PaneNode } from "../../paneTree";
import { useAgentReports } from "./useAgentReports";

const treeRef: { current: PaneNode | null } = { current: null };
const applyTree = vi.fn((next: PaneNode | null) => {
  treeRef.current = next;
  render();
});
function Harness({ tree }: { tree: PaneNode | null }) {
  useAgentReports({ projectName: "web", tree, treeRef, applyTree });
  return null;
}

let root: Root;
const render = () => root.render(<Harness tree={treeRef.current} />);
const reporting = () => collectTerminals(treeRef.current!).filter((t) => t.agentReports).map((t) => t.id);

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  status.entries = [];
  applyTree.mockClear();
  treeRef.current = {
    kind: "split",
    direction: "row",
    ratio: 0.5,
    a: makePaneLeaf("p1", [makeTerminal("t1", "One"), makeTerminal("t2", "Two")]),
    b: makePaneLeaf("p2", [makeTerminal("t3", "Three")]),
  };
  root = createRoot(document.createElement("div"));
  act(render);
});
afterEach(() => act(() => root.unmount()));

it("remembers the tabs whose agents reported after their status is gone", () => {
  status.entries = [{ paneID: "t2" }, { paneID: "t3" }, { paneID: "elsewhere" }, {}];
  act(() => status.changed!());
  expect(reporting()).toEqual(["t2", "t3"]);

  status.entries = [];
  act(() => status.changed!());
  expect(reporting()).toEqual(["t2", "t3"]);
  expect(applyTree).toHaveBeenCalledTimes(1);
});

it("changes nothing while the status isn't known, and stops listening once every tab reported", () => {
  status.entries = null;
  act(() => status.changed!());
  expect(applyTree).not.toHaveBeenCalled();

  status.entries = [{ paneID: "t1" }, { paneID: "t2" }, { paneID: "t3" }];
  act(() => status.changed!());
  expect(reporting()).toEqual(["t1", "t2", "t3"]);
  expect(status.changed).toBeNull();
});
