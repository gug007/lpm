// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import type { PaneNode } from "../../paneTree";
import { useFilesFocus } from "../../store/filesFocus";
import { useOpenChangesTab } from "./useOpenChangesTab";
import { useOpenUtilityTab } from "./useOpenUtilityTab";

const leaf = (id: string, ...kinds: string[]) =>
  ({
    kind: "leaf",
    id,
    activeTabIdx: 0,
    tabs: kinds.map((kind) => ({ id: `${id}-${kind}`, label: kind, kind })),
  }) as unknown as PaneNode;

async function open(tree: PaneNode | null) {
  let run!: () => Promise<void>;
  const focus = vi.fn();
  function Probe() {
    const treeRef = useRef(tree);
    const settled = useRef(Promise.resolve());
    const openUtility = useOpenUtilityTab(treeRef, settled, focus);
    run = useOpenChangesTab(treeRef, openUtility, () => {
      treeRef.current = leaf("new", "files");
    });
    return null;
  }
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  await act(async () => run());
  act(() => root.unmount());
  return focus;
}

beforeEach(() => useFilesFocus.setState({ requests: {} }));

it("shows the changes in the Files tab the project has", async () => {
  const focus = await open(leaf("p1", "terminal", "files"));
  expect(focus).toHaveBeenCalledWith("p1", 1);
  expect(useFilesFocus.getState().requests).toEqual({ p1: { kind: "changes", seq: 1 } });
});

it("opens one where no tab is open", async () => {
  const focus = await open(null);
  expect(focus).not.toHaveBeenCalled();
  expect(useFilesFocus.getState().requests.new.kind).toBe("changes");
});
