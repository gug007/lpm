// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { LaneCards } from "../boardLanes";
import type { BoardCard } from "../boardModel";
import type { OriginStatus } from "../originStatus";
import { useBoardDone } from "../store/boardDone";
import { useBranchPr } from "../store/branchPr";
import { useOriginStatus } from "../store/originStatus";
import { useRowStats } from "../store/rowStats";
import type { ProjectInfo, PullRequestInfo } from "../types";
import { useBoardLanes } from "./useBoardLanes";

const project = { name: "api", root: "/p/api" } as ProjectInfo;
const done = { key: "api:1", group: "done", project, agent: { key: "api:1", since: 1000 } } as unknown as BoardCard;
const stats = { branch: "fix", defaultBranch: "main", insertions: 1, deletions: 0, files: 1, lastCommitAt: 0, version: "" };
const pr = (state: PullRequestInfo["state"]) => ({ number: 7, url: "", state, title: "Fix", isDraft: false });
const status = (ahead: number): OriginStatus => ({
  branch: "fix",
  hasUpstream: true,
  ahead,
  behind: 0,
  base: "",
  baseBehind: 0,
  conflicted: false,
  changes: 0,
  fetched: true,
});

let host: HTMLDivElement;
let root: Root;
let renders: number;
let lanes: LaneCards[];

function Probe({ on }: { on: boolean }) {
  renders++;
  lanes = useBoardLanes([done], on);
  return null;
}

const laneOfCard = () => lanes.find((l) => l.cards.length)?.lane;

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement("div");
  root = createRoot(host);
  renders = 0;
  useBranchPr.setState({ entries: {} });
  useRowStats.setState({ entries: { [project.root]: stats } });
  useOriginStatus.setState({ entries: {} });
  useBoardDone.setState({ marks: {} });
});

afterEach(() => act(() => root.unmount()));

describe("useBoardLanes", () => {
  it("moves a finished card by its branch's pull request", () => {
    act(() => root.render(<Probe on />));
    expect(laneOfCard()).toBe("review");
    act(() => useBranchPr.getState().setEntry(project.root, { branch: "fix", pr: pr("OPEN"), checkedAt: 1 }));
    expect(laneOfCard()).toBe("ship");
    act(() => useBranchPr.getState().setEntry(project.root, { branch: "fix", pr: pr("MERGED"), checkedAt: 2 }));
    expect(laneOfCard()).toBe("done");
  });

  it("moves a card with no pull request by its commit, its push and the user's word", () => {
    act(() => root.render(<Probe on />));
    act(() => useRowStats.getState().set(project.root, { ...stats, files: 0 }));
    act(() => useOriginStatus.getState().setStatus(project.root, status(1)));
    expect(laneOfCard()).toBe("ship");
    act(() => useOriginStatus.getState().setStatus(project.root, status(0)));
    expect(laneOfCard()).toBe("ship");
    act(() => useBoardDone.getState().markDone(done.key));
    expect(laneOfCard()).toBe("done");
    act(() => useBoardDone.getState().unmarkDone(done.key));
    expect(laneOfCard()).toBe("ship");
  });

  it("doesn't redraw the board for a lookup that moves no card", () => {
    act(() => useBranchPr.getState().setEntry(project.root, { branch: "fix", pr: pr("OPEN"), checkedAt: 1 }));
    act(() => root.render(<Probe on />));
    const before = renders;
    act(() => useBranchPr.getState().setEntry(project.root, { branch: "fix", pr: pr("OPEN"), checkedAt: 2 }));
    act(() => useBranchPr.getState().setEntry("/p/other", { branch: "main", pr: pr("MERGED"), checkedAt: 2 }));
    act(() => useRowStats.getState().set(project.root, { ...stats, insertions: 9 }));
    expect(renders).toBe(before);
  });

  it("reads nothing while the board shows its grid", () => {
    act(() => root.render(<Probe on={false} />));
    const before = renders;
    act(() => useBranchPr.getState().setEntry(project.root, { branch: "fix", pr: pr("OPEN"), checkedAt: 1 }));
    expect(renders).toBe(before);
    expect(lanes).toEqual([]);
  });
});
