// @vitest-environment happy-dom
import { act, useRef } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, expect, it, vi } from "vitest";
import type { PaneNode } from "../../paneTree";
import { useFilesFocus, type FilesAsk } from "../../store/filesFocus";
import { useOpenFilesTab } from "./useOpenFilesTab";
import { useOpenUtilityTab } from "./useOpenUtilityTab";

const leaf = (id: string, ...kinds: string[]) =>
  ({
    kind: "leaf",
    id,
    activeTabIdx: 0,
    tabs: kinds.map((kind) => ({ id: `${id}-${kind}`, label: kind, kind })),
  }) as unknown as PaneNode;

async function open(tree: PaneNode | null, ask: FilesAsk = { kind: "changes" }) {
  let run!: (ask: FilesAsk) => Promise<void>;
  const focus = vi.fn();
  function Probe() {
    const treeRef = useRef(tree);
    const settled = useRef(Promise.resolve());
    const openUtility = useOpenUtilityTab(treeRef, settled, focus);
    run = useOpenFilesTab(treeRef, openUtility, () => {
      treeRef.current = leaf("new", "files");
    });
    return null;
  }
  const root = createRoot(document.createElement("div"));
  act(() => root.render(<Probe />));
  await act(async () => run(ask));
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

it("hands over the file it's asked for", async () => {
  const ask = { kind: "open", path: "src/a.ts", line: 0, col: 1 } as const;
  await open(leaf("p1", "files"), ask);
  expect(useFilesFocus.getState().requests.p1).toEqual({ ...ask, seq: 1 });
});
