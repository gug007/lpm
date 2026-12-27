import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn(), abort: vi.fn(), ask: vi.fn() }));
vi.mock("./notifications/toast", () => ({ toast: { error: mocks.error, success: mocks.success } }));
vi.mock("../bridge/commands", () => ({ GitAbortMerge: mocks.abort }));
vi.mock("./store/app", () => ({
  useAppStore: { getState: () => ({ projects: [{ name: "api", root: "/code/api" }] }) },
}));
vi.mock("./store/gitRequest", () => ({ useGitRequest: { getState: () => ({ ask: mocks.ask }) } }));

import { offersAutostash, pullConflictText, pullErrorText, toastPullError } from "./gitPullErrors";
import type { ToastOptions } from "./notifications/types";

const LANDED = "Pulled, but README.md has conflicts. Resolve the conflict markers before you commit.";
const BLOCKED =
  "Your uncommitted changes to README.md would be overwritten by the new commits. Commit or stash them first, or pull with autostash.";
const STOPPED = "The pull stopped on conflicts in pipeline/features.py and pipeline/train.py.";
const TAILS = [
  " Resolve them to finish it, or abort the merge to undo the pull.",
  " Resolve them and commit, or run `git merge --abort` to undo the pull.",
];

describe("pull errors", () => {
  it("offers autostash only when local changes are in the way", () => {
    expect(offersAutostash(BLOCKED)).toBe(true);
    expect(offersAutostash("fatal: no upstream")).toBe(false);
  });

  it("keeps a pull that landed with conflicts from reading as failed", () => {
    expect(pullErrorText(LANDED, "Pull failed")).toBe(LANDED);
    expect(pullErrorText(LANDED, "Pull failed in api", "api")).toBe(`api: ${LANDED}`);
    expect(pullErrorText("fatal: no upstream", "Pull failed")).toBe("Pull failed: fatal: no upstream");
  });

  it("names the conflicted files, from this lpm or an older one", () => {
    for (const tail of TAILS) expect(pullConflictText(STOPPED + tail)).toBe(STOPPED);
    expect(pullConflictText(LANDED)).toBeNull();
    expect(pullConflictText(BLOCKED)).toBeNull();
  });
});

describe("a pull's error toast", () => {
  const retry = vi.fn();
  const shown = (err: string, more = {}): [string, ToastOptions] => {
    toastPullError(err, { label: "Couldn't sync", projectPath: "/code/api", retry, retryWithAutostash: vi.fn(), ...more });
    return mocks.error.mock.lastCall as [string, ToastOptions];
  };
  beforeEach(() => vi.clearAllMocks());

  it("leads to the conflicts or undoes the pull, and doesn't retry", async () => {
    const [text, options] = shown(STOPPED + TAILS[0]);
    expect(text).toBe(`Couldn't sync: ${STOPPED}`);
    expect(options.retry).toBeUndefined();
    expect([options.action, ...options.actions!].map((a) => a!.label)).toEqual(["Resolve conflicts…", "Undo the pull"]);
    options.action!.onClick();
    expect(mocks.ask).toHaveBeenCalledWith({ name: "api", path: "/code/api", kind: "merge" });
    options.actions![0].onClick();
    expect(mocks.abort).toHaveBeenCalledWith("/code/api");
    await vi.waitFor(() => expect(mocks.success).toHaveBeenCalledWith("Pull undone"));
  });

  it("opens the window's own dialog where it has one", () => {
    const resolve = vi.fn();
    shown(STOPPED + TAILS[0], { resolve })[1].action!.onClick();
    expect(resolve).toHaveBeenCalled();
    expect(mocks.ask).not.toHaveBeenCalled();
  });

  it("offers the conflicts alone once the pull went through", () => {
    const [text, options] = shown(LANDED);
    expect(text).toBe(LANDED);
    expect(options.action!.label).toBe("Resolve conflicts…");
    expect([options.actions, options.retry]).toEqual([undefined, undefined]);
  });

  it("keeps Retry for anything else, and autostash for changes in the way", () => {
    expect(shown("fatal: no upstream")[1]).toMatchObject({ retry, action: undefined });
    expect(shown(BLOCKED)[1]).toMatchObject({ retry: undefined, action: { label: "Pull with autostash" } });
    expect(shown(BLOCKED, { retryWithAutostash: undefined })[1]).toMatchObject({ retry, action: undefined });
  });
});
