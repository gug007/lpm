// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../CommitModal", () => ({
  CommitModal: ({ onClose, onCommitted }: { onClose: () => void; onCommitted: () => void }) => (
    <div>
      commit dialog
      <button onClick={onCommitted}>Discard file</button>
      <button onClick={onClose}>Cancel</button>
    </div>
  ),
}));
vi.mock("../PrMergeCard", () => ({ PrMergeCard: () => <div>merge card</div> }));
vi.mock("../BatchDeleteDialog", () => ({ BatchDeleteDialog: () => <div>remove dialog</div> }));
vi.mock("../todos/TodoReviewModal", () => ({
  TodoReviewModal: () => <div>review dialog</div>,
  requestTodoReview: () => {},
  useForgetClosedReview: () => {},
}));
vi.mock("../../hooks/useRowStatsPoller", () => ({ checkRowStats: vi.fn(async () => {}) }));
vi.mock("../../store/app", async () => {
  const { create } = await import("zustand");
  return { useAppStore: create(() => ({ projects: [], removingNames: new Set<string>(), removeProjectsBatch: async () => [] })) };
});
vi.mock("../../hooks/useArmedMerge", async () => {
  const { usePrMergeWatch } = await import("../../store/prMergeWatch");
  return { useArmedMerge: (path: string) => usePrMergeWatch((s) => s.watches[path]) };
});

import type { BoardLane } from "../../boardLanes";
import { checkRowStats } from "../../hooks/useRowStatsPoller";
import { useAppStore } from "../../store/app";
import { useBranchPr } from "../../store/branchPr";
import { useMergedCopies } from "../../store/mergedCopies";
import { usePrMergeWatch } from "../../store/prMergeWatch";
import { useRowStats } from "../../store/rowStats";
import type { PrCheck, ProjectInfo } from "../../types";
import { BoardLaneActions } from "./BoardLaneActions";

const copy = { name: "api-2", root: "/p/api-2", parentName: "api", statusEntries: [] } as unknown as ProjectInfo;
const stats = { branch: "fix", defaultBranch: "main", insertions: 25, deletions: 2, files: 5, lastCommitAt: 0, version: "" };
const check = (state: PrCheck["state"]) => ({ name: state, state, url: "" }) as PrCheck;

let host: HTMLDivElement;
let root: Root;
let opened: number;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  opened = 0;
  useRowStats.setState({ entries: {} });
  useBranchPr.setState({ entries: {} });
  useMergedCopies.setState({ entries: {} });
  usePrMergeWatch.setState({ watches: {} });
  useAppStore.setState({ removingNames: new Set() });
  vi.mocked(checkRowStats).mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

function show(lane: BoardLane) {
  act(() =>
    root.render(
      <div onClick={() => opened++}>
        <BoardLaneActions lane={lane} project={copy} projectLabel="api copy" />
      </div>,
    ),
  );
}

const buttons = () => [...host.querySelectorAll("button")].map((b) => b.textContent);
const press = (label: string) =>
  act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.click());

describe("BoardLaneActions", () => {
  it("offers nothing where the card itself is the next step", () => {
    show("needs-you");
    show("working");
    expect(host.textContent).toBe("");
  });

  it("offers Review and Commit while the checkout holds changes, without opening the chat", () => {
    show("review");
    expect(buttons()).toEqual([]);
    act(() => useRowStats.getState().set(copy.root, stats));
    expect(buttons()).toEqual(["Review", "Commit"]);
    press("Commit");
    expect(host.textContent).toContain("commit dialog");
    expect(opened).toBe(0);
  });

  it("keeps the commit dialog open when a file in it is discarded, and recounts the changes", () => {
    act(() => useRowStats.getState().set(copy.root, stats));
    show("review");
    press("Commit");
    press("Discard file");
    expect(host.textContent).toContain("commit dialog");
    expect(checkRowStats).toHaveBeenCalledTimes(1);
    press("Cancel");
    expect(host.textContent).not.toContain("commit dialog");
    expect(checkRowStats).toHaveBeenCalledTimes(1);
  });

  it("says how an open pull request's checks stand, and merges it once they pass", () => {
    const pr = { number: 42, url: "", state: "OPEN" as const, title: "Fix", isDraft: false, checks: [check("pass"), check("pending")] };
    act(() => useBranchPr.getState().setEntry(copy.root, { branch: "fix", pr, checkedAt: 0 }));
    show("pr");
    expect(host.textContent).toContain("PR #42 · 1 running");
    expect(buttons()).toEqual(["Merge when green"]);
    act(() => usePrMergeWatch.setState({ watches: { [copy.root]: { number: 42 } as never } }));
    expect(buttons()).toEqual(["Merges when green"]);
    press("Merges when green");
    expect(host.textContent).toContain("merge card");
    expect(opened).toBe(0);
  });

  it("offers to clean up a merged copy only once nothing in it would be lost", () => {
    show("merged");
    expect(buttons()).toEqual([]);
    act(() => useMergedCopies.getState().setEntry(copy.root, { number: 42, title: "Fix", clean: false }));
    expect(buttons()).toEqual([]);
    act(() => useMergedCopies.getState().setEntry(copy.root, { number: 42, title: "Fix", clean: true }));
    expect(buttons()).toEqual(["Clean up copy"]);
    press("Clean up copy");
    expect(host.textContent).toContain("remove dialog");
    expect(opened).toBe(0);
  });

  it("stops offering to clean up a copy while it is being removed", () => {
    act(() => useMergedCopies.getState().setEntry(copy.root, { number: 42, title: "Fix", clean: true }));
    show("merged");
    expect(buttons()).toEqual(["Clean up copy"]);
    act(() => useAppStore.setState({ removingNames: new Set([copy.name]) }));
    expect(buttons()).toEqual([]);
  });
});
