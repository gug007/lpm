// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrCheck, PrMergeOffer, PrMergeWatch, PullRequestMergeInfo } from "../types";

const mocks = vi.hoisted(() => ({
  checkout: vi.fn(),
  pull: vi.fn(),
  open: vi.fn(),
  copy: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  settings: {} as Record<string, unknown>,
  offer: vi.fn(),
  merge: vi.fn(),
  whenReady: vi.fn(),
  cancel: vi.fn(),
  watch: vi.fn(),
  fix: vi.fn(),
}));

vi.mock("../../bridge/commands", async (original) => ({
  ...(await original<typeof import("../../bridge/commands")>()),
  PullRequestMergeOffer: mocks.offer,
  MergePullRequest: mocks.merge,
  MergePullRequestWhenReady: mocks.whenReady,
  CancelPullRequestMerge: mocks.cancel,
  PullRequestMergeWatch: mocks.watch,
  CheckoutBranch: (...args: unknown[]) => mocks.checkout(...args),
  PullBranch: (...args: unknown[]) => mocks.pull(...args),
  SetClipboardText: (text: string) => mocks.copy(text),
}));
vi.mock("../../bridge/runtime", () => ({
  EventsOn: () => () => {},
  EventsEmit: () => {},
  BrowserOpenURL: (url: string) => mocks.open(url),
}));
vi.mock("../notifications/toast", () => ({
  toast: { success: mocks.success, error: mocks.error },
}));
vi.mock("../store/settings", async (original) => ({
  ...(await original<typeof import("../store/settings")>()),
  getSettings: () => mocks.settings,
}));
vi.mock("../ciFix", async (original) => ({
  ...(await original<typeof import("../ciFix")>()),
  startFix: mocks.fix,
}));

import { CHECKS_LISTED_WITHIN_MS } from "../hooks/usePrMergeOffer";
import { useBranchPr } from "../store/branchPr";
import { usePrMergeWatch } from "../store/prMergeWatch";
import { PRCreatedView } from "./PRCreatedView";

let container: HTMLDivElement;
let root: Root;

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

function buttons(): HTMLButtonElement[] {
  return Array.from(container.querySelectorAll("button"));
}

const switchButton = () => buttons().find((b) => b.textContent?.startsWith("Switch"))!;

function render(onSwitched = vi.fn(), onBusyChange = vi.fn(), draft = false, onClose = vi.fn()) {
  act(() =>
    root.render(
      <PRCreatedView
        projectName="api"
        projectPath="/p"
        branch="feat/x"
        base="main"
        url="https://github.com/o/r/pull/9"
        draft={draft}
        onSwitched={onSwitched}
        onBusyChange={onBusyChange}
        onClose={onClose}
      />,
    ),
  );
  return { onSwitched, onBusyChange, onClose };
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.settings = {};
  mocks.offer.mockResolvedValue(null);
  mocks.watch.mockResolvedValue(null);
  useBranchPr.setState({ entries: {} });
  usePrMergeWatch.setState({ watches: {}, merged: {} });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.resetAllMocks();
  localStorage.clear();
  vi.useRealTimers();
});

describe("PRCreatedView", () => {
  it("shows the branch pair and opens the PR on GitHub", () => {
    render();
    expect(container.textContent).toContain("Pull request #9 created");
    expect(container.textContent).not.toContain("Draft");
    expect(container.textContent).toContain("feat/x → main");
    expect(switchButton().textContent).toBe("Switch to main and pull");
    act(() => buttons().find((b) => b.textContent === "Open on GitHub")!.click());
    expect(mocks.open).toHaveBeenCalledWith("https://github.com/o/r/pull/9");
  });

  it("marks a draft and confirms the copy on the button itself", async () => {
    vi.useFakeTimers();
    mocks.copy.mockResolvedValue(undefined);
    render(vi.fn(), vi.fn(), true);
    expect(container.textContent).toContain("Draft");
    expect(container.textContent).toContain("https://github.com/o/r/pull/9");

    act(() => container.querySelector<HTMLButtonElement>('[aria-label="Copy link"]')!.click());
    await flush();
    expect(mocks.copy).toHaveBeenCalledWith("https://github.com/o/r/pull/9");
    expect(container.querySelector('[aria-label="Copied"]')).not.toBeNull();
    expect(mocks.success).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1500));
    expect(container.querySelector('[aria-label="Copy link"]')).not.toBeNull();
  });

  it("reports a failed copy and keeps the button as it was", async () => {
    mocks.copy.mockRejectedValue("denied");
    render();

    act(() => container.querySelector<HTMLButtonElement>('[aria-label="Copy link"]')!.click());
    await flush();
    expect(mocks.error).toHaveBeenCalledWith("Copy failed: denied");
    expect(container.querySelector('[aria-label="Copied"]')).toBeNull();
  });

  it("checks out the base, pulls with the saved strategy, then reports back", async () => {
    mocks.settings = { gitPull: { strategy: "rebase", autoStash: true, prune: false } };
    mocks.checkout.mockResolvedValue(undefined);
    mocks.pull.mockResolvedValue(undefined);
    const { onSwitched, onBusyChange } = render();

    act(() => switchButton().click());
    expect(onBusyChange).toHaveBeenCalledWith(true);
    expect(switchButton().textContent).toBe("Switching to main…");
    await flush();

    expect(mocks.checkout).toHaveBeenCalledWith("/p", "main", "");
    expect(mocks.pull).toHaveBeenCalledTimes(1);
    expect(mocks.pull.mock.calls[0][0]).toBe("/p");
    expect(mocks.pull.mock.calls[0][1]).toBe("rebase");
    expect(mocks.checkout.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.pull.mock.invocationCallOrder[0],
    );
    expect(mocks.success).toHaveBeenCalledWith(
      "Switched to main and pulled the latest changes",
    );
    expect(onSwitched).toHaveBeenCalledTimes(1);
    expect(onBusyChange).toHaveBeenLastCalledWith(false);
  });

  it("stays put and does not pull when the checkout fails", async () => {
    mocks.checkout.mockRejectedValue(new Error("dirty tree"));
    const { onSwitched } = render();

    act(() => switchButton().click());
    await flush();

    expect(mocks.pull).not.toHaveBeenCalled();
    expect(mocks.error).toHaveBeenCalledWith("Couldn't switch to main: Error: dirty tree");
    expect(onSwitched).not.toHaveBeenCalled();
    expect(switchButton().textContent).toBe("Switch to main and pull");
  });

  it("still reports the switch when only the pull fails", async () => {
    mocks.checkout.mockResolvedValue(undefined);
    mocks.pull.mockRejectedValue(new Error("no upstream"));
    const { onSwitched } = render();

    act(() => switchButton().click());
    await flush();

    expect(mocks.error).toHaveBeenCalledWith(
      "Switched to main, but pull failed: Error: no upstream",
      expect.anything(),
    );
    expect(onSwitched).toHaveBeenCalledTimes(1);
  });

  describe("merging", () => {
    const CHECK = { workflow: "CI", url: "" };
    const running: PrCheck[] = [
      { ...CHECK, name: "build", state: "pass" },
      { ...CHECK, name: "test", state: "pending" },
    ];
    const passed: PrCheck[] = [{ ...CHECK, name: "test", state: "pass" }];
    const offer = (
      merge: Partial<PrMergeOffer> = {},
      extra: Partial<PullRequestMergeInfo> = {},
    ): PullRequestMergeInfo => ({
      number: 9,
      url: "https://github.com/o/r/pull/9",
      state: "OPEN",
      title: "Retry failed uploads",
      isDraft: false,
      checks: passed,
      merge: {
        mergeable: "MERGEABLE",
        state: "CLEAN",
        review: "",
        head: "9e7d031",
        base: "main",
        methods: ["merge", "squash", "rebase"],
        deletesBranch: false,
        ...merge,
      },
      ...extra,
    });
    const text = () => container.textContent ?? "";
    const button = (label: string) => buttons().find((b) => b.textContent === label);
    const waiting: PrMergeWatch = {
      path: "/p",
      number: 9,
      title: "Retry failed uploads",
      method: "squash",
      deleteBranch: true,
      bypass: false,
      state: "waiting",
      deletedBranch: false,
    };

    async function show(answer: PullRequestMergeInfo | null, draft = false) {
      mocks.offer.mockResolvedValue(answer);
      const props = render(vi.fn(), vi.fn(), draft);
      await flush();
      return props;
    }

    it("doesn't take a pull request without its checks yet for one ready to merge", async () => {
      vi.useFakeTimers();
      await show(offer({}, { checks: [] }));
      expect(text()).toContain("Asking GitHub which checks will run");
      expect(button("Merge when checks pass")!.disabled).toBe(true);
      expect(button("Squash and merge")).toBeUndefined();

      mocks.offer.mockResolvedValue(offer({ state: "UNSTABLE" }, { checks: running }));
      await act(async () => vi.advanceTimersByTimeAsync(3_000));
      expect(text()).toContain("1 running");
      expect(button("Merge when checks pass")!.disabled).toBe(false);
    });

    it("merges one without checks once none turned up", async () => {
      vi.useFakeTimers();
      await show(offer({}, { checks: [] }));
      for (let ms = 0; ms <= CHECKS_LISTED_WITHIN_MS; ms += 3_000) {
        await act(async () => vi.advanceTimersByTimeAsync(3_000));
      }
      expect(text()).toContain("No checks");
      expect(button("Squash and merge")!.disabled).toBe(false);
    });

    it("waits for the checks, can be stopped, and turns into the merged screen", async () => {
      mocks.whenReady.mockResolvedValue(undefined);
      mocks.cancel.mockResolvedValue(undefined);
      await show(offer({ state: "UNSTABLE" }, { checks: running }));

      await act(async () => button("Merge when checks pass")!.click());
      expect(mocks.whenReady).toHaveBeenCalledWith("/p", 9, "Retry failed uploads", "squash", true, false);
      expect(text()).toContain("Merging when checks pass");
      expect(text()).toContain("Stops if a check fails. You can close this window.");

      await act(async () => button("Don't merge")!.click());
      expect(mocks.cancel).toHaveBeenCalledWith("/p");
      expect(button("Merge when checks pass")).toBeDefined();

      await act(async () => button("Merge when checks pass")!.click());
      act(() => usePrMergeWatch.getState().apply({ ...waiting, state: "merged", deletedBranch: true }));
      expect(text()).toContain("Pull request #9 merged into main");
      expect(text()).toContain("Its branch was deleted on GitHub. This checkout stays on feat/x.");
      expect(buttons().filter((b) => b.textContent === "Switch to main and pull")).toHaveLength(1);
    });

    it("merges one that is ready, and says so here instead of in a toast", async () => {
      mocks.merge.mockResolvedValue(false);
      useBranchPr.getState().setEntry("/p", { branch: "feat/x", pr: offer(), checkedAt: 0 });
      const { onClose } = await show(offer());
      act(() => container.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click());
      await act(async () => button("Squash and merge")!.click());
      expect(mocks.merge).toHaveBeenCalledWith("/p", 9, "squash", "9e7d031", false, false);
      expect(text()).toContain("Pull request #9 merged into main");
      expect(text()).not.toContain("deleted on GitHub");
      expect(mocks.success).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
      expect(useBranchPr.getState().entries["/p"].pr?.state).toBe("MERGED");
    });

    it("says so when the pull request was merged somewhere else", async () => {
      await show(offer());
      act(() =>
        useBranchPr.getState().setEntry("/p", { branch: "feat/x", pr: { ...offer(), state: "MERGED" }, checkedAt: 0 }),
      );
      expect(text()).toContain("Pull request #9 merged into main");
    });

    it("hands a failing check to an agent and holds the merge back", async () => {
      const failing: PrCheck[] = [{ ...CHECK, name: "test", state: "fail" }];
      const { onClose } = await show(offer({ state: "UNSTABLE" }, { checks: failing, fixPrompt: "Fix the test" }));
      expect(text()).toContain("1 failing");
      expect(button("Squash and merge")!.disabled).toBe(true);
      expect(container.querySelector('input[type="checkbox"]')).toBeNull();
      act(() => buttons().find((b) => b.textContent?.startsWith("Fix with"))!.click());
      expect(mocks.fix).toHaveBeenCalledWith("api", expect.objectContaining({ agent: "claude" }), "Fix the test");
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("offers no merging for a draft", async () => {
      await show(offer(), true);
      expect(mocks.offer).not.toHaveBeenCalled();
      expect(text()).not.toContain("merge");
    });

    it("leaves another branch's pull request alone", async () => {
      await show(offer({}, { number: 10 }));
      expect(button("Squash and merge")).toBeUndefined();
      expect(text()).toContain("GitHub didn't say how this pull request stands.");
    });

    it("says the wait goes on after switching to the base branch", async () => {
      mocks.checkout.mockResolvedValue(undefined);
      mocks.pull.mockResolvedValue(undefined);
      mocks.watch.mockResolvedValue(waiting);
      const { onSwitched } = await show(offer({ state: "UNSTABLE" }, { checks: running }));
      await act(async () => switchButton().click());
      expect(mocks.success).toHaveBeenCalledWith("Switched to main and pulled the latest changes", {
        description: "lpm still merges #9 once its checks pass.",
      });
      expect(mocks.cancel).not.toHaveBeenCalled();
      expect(onSwitched).toHaveBeenCalledTimes(1);
    });
  });
});
