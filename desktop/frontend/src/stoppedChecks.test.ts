import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BranchCiLookup } from "./branchCi";
import type { CiFixLoop, PrCheckState, PullRequestInfo } from "./types";

const ci = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock("./branchCi", () => ({ fetchBranchCi: ci.fetch }));
vi.mock("./store/app", () => ({ useAppStore: { getState: () => ({ projects: [{ name: "api", root: "/p" }] }) } }));

import { settleStoppedLoop } from "./stoppedChecks";
import { useBranchPr } from "./store/branchPr";
import { fixLoopKey, useCiFixLoops } from "./store/ciFixLoop";

const pr = (state: PrCheckState): PullRequestInfo => ({
  number: 42,
  url: "",
  title: "Add retries",
  state: "OPEN",
  isDraft: false,
  checks: [{ name: "test", workflow: "CI", state, url: "" }],
});
const loop: CiFixLoop = {
  project: "api",
  agent: "Claude Code",
  branch: "retries",
  round: 3,
  maxRounds: 3,
  state: "stopped",
  sha: "7c41e2a",
  detail: "CI still fails after 3 rounds.",
  progress: 1,
};
const answer = (lookup: Partial<BranchCiLookup>) => ci.fetch.mockResolvedValue({ pr: null, commit: null, ...lookup });
const shown = () => useBranchPr.getState().entries["/p"].pr;
const unfinished = () => useCiFixLoops.getState().unfinished.api;

describe("settleStoppedLoop", () => {
  beforeEach(() => {
    ci.fetch.mockReset();
    useBranchPr.setState({ entries: { "/p": { branch: "retries", pr: pr("pending"), checkedAt: 0 } } });
    useCiFixLoops.setState({ unfinished: {} });
  });

  it("shows the failure it stopped on at once, not the checks of a poll ago", async () => {
    answer({ pr: pr("fail") });
    await settleStoppedLoop(loop);
    expect(shown()).toEqual(pr("fail"));
    expect(unfinished()).toBeUndefined();
  });

  it("notes checks that still run, or that GitHub couldn't tell", async () => {
    answer({ pr: pr("pending") });
    await settleStoppedLoop(loop);
    expect(unfinished()).toBe(fixLoopKey(loop));
    useCiFixLoops.setState({ unfinished: {} });
    answer({});
    await settleStoppedLoop(loop);
    expect(shown()).toEqual(pr("pending"));
    expect(unfinished()).toBe(fixLoopKey(loop));
  });

  it("leaves a newer answer and another branch alone", async () => {
    ci.fetch.mockImplementation(async () => {
      useBranchPr.getState().setEntry("/p", { branch: "main", pr: pr("pass"), checkedAt: 1 });
      return { pr: pr("fail"), commit: null };
    });
    await settleStoppedLoop(loop);
    expect(shown()).toEqual(pr("pass"));
    expect(unfinished()).toBeUndefined();
  });
});
