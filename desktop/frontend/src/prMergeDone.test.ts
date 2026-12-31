import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ToastAction } from "./notifications/types";
import type { ProjectInfo, PullRequestInfo } from "./types";

const mocks = vi.hoisted(() => ({
  checkout: vi.fn(),
  pull: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  loading: vi.fn(() => "t1"),
}));
vi.mock("../bridge/commands", async (original) => ({
  ...(await original<typeof import("../bridge/commands")>()),
  CheckoutBranch: mocks.checkout,
  PullBranch: mocks.pull,
}));
vi.mock("./notifications/toast", () => ({
  toast: { success: mocks.success, error: mocks.error, loading: mocks.loading },
}));

import { afterMerge } from "./prMergeDone";
import { useAppStore } from "./store/app";
import { useBranchPr } from "./store/branchPr";

const PR: PullRequestInfo = {
  number: 42,
  url: "https://github.com/o/r/pull/42",
  state: "OPEN",
  title: "Add a trial",
  isDraft: false,
};
const on = (branch: string, pr: PullRequestInfo | null = PR) =>
  useBranchPr.setState({ entries: { "/p": { branch, pr, checkedAt: 0 } } });
const project = (extra: Partial<ProjectInfo> = {}) =>
  useAppStore.setState({ projects: [{ name: "saas", root: "/p", ...extra } as ProjectInfo] });
const offered = () => mocks.success.mock.calls[0][1].action as ToastAction | undefined;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.checkout.mockResolvedValue(undefined);
  mocks.pull.mockResolvedValue(undefined);
  on("feat/billing-flow");
  project();
});

describe("afterMerge", () => {
  it("offers to switch to the branch it merged into, and pulls there", async () => {
    await afterMerge("/p", 42, false, { base: "main" });
    expect(mocks.success).toHaveBeenCalledWith("Merged #42", {
      description: "This checkout stays on feat/billing-flow.",
      action: { label: "Switch to main", onClick: expect.any(Function) },
      duration: 10_000,
    });

    offered()!.onClick();
    await vi.waitFor(() =>
      expect(mocks.success).toHaveBeenLastCalledWith("Switched to main and pulled the latest changes", { id: "t1" }),
    );
    expect(mocks.loading).toHaveBeenCalledWith("Switching to main");
    expect(mocks.checkout).toHaveBeenCalledWith("/p", "main", "");
    expect(mocks.pull).toHaveBeenCalledTimes(1);
  });

  it("says so in the same toast when the switch doesn't work", async () => {
    mocks.checkout.mockRejectedValue("Your local changes would be overwritten");
    await afterMerge("/p", 42, false, { base: "main" });
    offered()!.onClick();
    await vi.waitFor(() =>
      expect(mocks.error).toHaveBeenCalledWith("Couldn't switch to main: Your local changes would be overwritten", { id: "t1" }),
    );
    expect(mocks.pull).not.toHaveBeenCalled();
  });

  it("leaves it out where it can't help", async () => {
    const cases: [string, () => void, string | undefined][] = [
      ["a worktree", () => project({ parentName: "saas", worktree: true }), "main"],
      ["already on the base", () => on("main"), "main"],
      ["another branch by now", () => on("feat/next", { ...PR, number: 43 }), "main"],
      ["an older computer that doesn't say", () => {}, undefined],
    ];
    for (const [why, given, base] of cases) {
      mocks.success.mockClear();
      on("feat/billing-flow");
      project();
      given();
      void afterMerge("/p", 42, false, { base });
      expect(offered(), why).toBeUndefined();
    }
  });
});
