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
vi.mock("../../gitPushErrors", () => ({ pushBranch: vi.fn(async () => {}), pullAndPush: vi.fn(async () => {}) }));
vi.mock("../../notifications/toast", () => ({ toast: { success: vi.fn() } }));
vi.mock("../../hooks/useCiFixLoop", async () => {
  const { useCiFixLoops } = await import("../../store/ciFixLoop");
  return { useCiFixLoop: (name: string) => useCiFixLoops((s) => s.loops[name]) };
});
const cancel = vi.hoisted(() => ({ merge: vi.fn(async () => {}), fix: vi.fn(async () => {}) }));
vi.mock("../../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../../bridge/commands")>()),
  CancelPullRequestMerge: cancel.merge,
  CancelCiFixLoop: cancel.fix,
}));
vi.mock("../../hooks/useArmedMerge", async () => {
  const { usePrMergeWatch } = await import("../../store/prMergeWatch");
  return { useArmedMerge: (path: string) => usePrMergeWatch((s) => s.watches[path]) };
});

import type { BoardLane } from "../../boardLanes";
import { pullAndPush, pushBranch } from "../../gitPushErrors";
import { checkRowStats } from "../../hooks/useRowStatsPoller";
import { toast } from "../../notifications/toast";
import type { OriginStatus } from "../../originStatus";
import { useAppStore } from "../../store/app";
import { useBoardDone } from "../../store/boardDone";
import { useBranchPr } from "../../store/branchPr";
import { useCiFixLoops } from "../../store/ciFixLoop";
import { useMergedCopies } from "../../store/mergedCopies";
import { useOriginStatus } from "../../store/originStatus";
import { useGitRequest } from "../../store/gitRequest";
import { usePrMergeWatch } from "../../store/prMergeWatch";
import { useRowStats } from "../../store/rowStats";
import type { CiFixLoop, PrCheck, ProjectInfo } from "../../types";
import { BoardLaneActions } from "./BoardLaneActions";

const copy = { name: "api-2", root: "/p/api-2", parentName: "api", statusEntries: [] } as unknown as ProjectInfo;
const stats = { branch: "fix", defaultBranch: "main", insertions: 25, deletions: 2, files: 5, lastCommitAt: 0, version: "" };
const check = (state: PrCheck["state"]) => ({ name: state, state, url: "" }) as PrCheck;
const loop: CiFixLoop = {
  project: copy.name,
  agent: "Claude Code",
  branch: "fix",
  round: 0,
  maxRounds: 3,
  state: "watching",
  sha: "7c41e2a",
  detail: "Claude Code is fixing 7c41e2a",
  progress: 0,
};
const origin = (ahead: number, behind = 0): OriginStatus => ({
  branch: "main",
  hasUpstream: true,
  ahead,
  behind,
  base: "",
  baseBehind: 0,
  conflicted: false,
  changes: 0,
  fetched: true,
});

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
  usePrMergeWatch.setState({ watches: {}, stopped: {} });
  useCiFixLoops.setState({ loops: {}, dismissed: {} });
  useOriginStatus.setState({ entries: {} });
  useBoardDone.setState({ marks: {} });
  vi.mocked(pushBranch).mockClear();
  vi.mocked(pullAndPush).mockClear();
  vi.mocked(toast.success).mockClear();
  useAppStore.setState({ removingNames: new Set() });
  vi.mocked(checkRowStats).mockClear();
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
});

function show(lane: BoardLane, conflict = false) {
  act(() =>
    root.render(
      <div onClick={() => opened++}>
        <BoardLaneActions lane={lane} cardKey="api-2:1" project={copy} projectLabel="api copy" conflict={conflict} />
      </div>,
    ),
  );
}

const buttons = () => [...host.querySelectorAll("button")].map((b) => b.textContent);
const press = (label: string) =>
  act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.click());

describe("BoardLaneActions", () => {
  it("says a branch is stuck on a merge conflict and opens the window that settles it", () => {
    show("needs-you", true);
    expect(host.textContent).toContain("Merge conflict");
    expect(host.textContent).toContain("The last pull or merge stopped on conflicts");
    press("Resolve");
    expect(useGitRequest.getState().take()).toEqual({ name: copy.name, path: copy.root, kind: "merge" });
    expect(opened).toBe(0);
    show("needs-you");
    expect(buttons()).toEqual([]);
  });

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
    show("ship");
    expect(host.textContent).toContain("PR #42 · 1 running");
    expect(buttons()).toEqual(["Merge when green"]);
    act(() => usePrMergeWatch.setState({ watches: { [copy.root]: { number: 42 } as never } }));
    expect(host.textContent).toContain("Merges when the checks pass");
    expect(buttons()).toEqual(["Details", "Stop"]);
    press("Details");
    expect(host.textContent).toContain("merge card");
    expect(opened).toBe(0);
  });

  it("says which round a card shipped to merged is in, and stops the fixing and the merge together", async () => {
    const pr = { number: 42, url: "", state: "OPEN" as const, title: "Fix", isDraft: false, checks: [check("fail")] };
    act(() => {
      useBranchPr.getState().setEntry(copy.root, { branch: "fix", pr, checkedAt: 0 });
      useCiFixLoops.setState({ loops: { [copy.name]: { ...loop, state: "fixing", round: 2 } } });
      usePrMergeWatch.setState({ watches: { [copy.root]: { number: 42 } as never } });
    });
    show("ship");
    expect(host.textContent).toContain("Fixing, round 2 of 3");
    await act(async () => press("Stop"));
    expect(cancel.merge).toHaveBeenCalledWith(copy.root);
    expect(cancel.fix).toHaveBeenCalledWith(copy.name);
    expect(opened).toBe(0);
  });

  it("asks for the user with why when shipping got stuck, until told it's seen", () => {
    const pr = { number: 42, url: "", state: "OPEN" as const, title: "Fix", isDraft: false, checks: [check("fail")] };
    act(() => useBranchPr.getState().setEntry(copy.root, { branch: "fix", pr, checkedAt: 0 }));
    show("needs-you");
    expect(host.textContent).toBe("");
    act(() =>
      useCiFixLoops.setState({
        loops: { [copy.name]: { ...loop, state: "stopped", round: 3, detail: "CI still fails after 3 rounds." } },
      }),
    );
    expect(host.textContent).toContain("StuckCI still fails after 3 rounds.");
    press("Dismiss");
    expect(host.textContent).toBe("");
  });

  it("pushes a branch with no pull request, pulling first when another copy pushed", async () => {
    act(() => useOriginStatus.getState().setStatus(copy.root, origin(2)));
    show("ship");
    expect(host.textContent).toContain("2 commits to push");
    await act(async () => press("Push"));
    expect(pushBranch).toHaveBeenCalledWith(copy.root, "api copy", "main", 2);
    act(() => useOriginStatus.getState().setStatus(copy.root, origin(1, 3)));
    expect(host.textContent).toContain("1 commit to push, 3 new on origin first");
    press("Pull and push");
    expect(pullAndPush).toHaveBeenCalledWith(copy.root, "main");
    expect(opened).toBe(0);
  });

  it("takes the user's word that a pushed branch is done, and takes it back", () => {
    act(() => useOriginStatus.getState().setStatus(copy.root, origin(0)));
    show("ship");
    expect(host.textContent).toContain("Everything is pushed to main");
    press("Done");
    expect(useBoardDone.getState().marks["api-2:1"]).toBeTypeOf("number");
    const undo = vi.mocked(toast.success).mock.calls[0][1]?.action;
    act(() => undo?.onClick());
    expect(useBoardDone.getState().marks).toEqual({});
    expect(opened).toBe(0);
  });

  it("leaves an open pull request's branch to its merge", () => {
    const pr = { number: 42, url: "", state: "OPEN" as const, title: "Fix", isDraft: false, checks: [] };
    act(() => useBranchPr.getState().setEntry(copy.root, { branch: "main", pr, checkedAt: 0 }));
    act(() => useOriginStatus.getState().setStatus(copy.root, origin(0)));
    show("ship");
    expect(buttons()).toEqual(["Merge"]);
  });

  it("offers to clean up a merged copy only once nothing in it would be lost", () => {
    show("done");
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
    show("done");
    expect(buttons()).toEqual(["Clean up copy"]);
    act(() => useAppStore.setState({ removingNames: new Set([copy.name]) }));
    expect(buttons()).toEqual([]);
  });
});
