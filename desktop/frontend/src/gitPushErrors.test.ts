// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pull: vi.fn(async () => {}),
  push: vi.fn(async () => {}),
  announce: vi.fn(),
  toast: { loading: vi.fn(() => "t1"), success: vi.fn(), error: vi.fn() },
}));

vi.mock("../bridge/commands", () => ({ PullBranch: mocks.pull, GitPush: mocks.push }));
vi.mock("./pullConflict", () => ({ openConflicts: vi.fn(), undoPullAction: vi.fn() }));
vi.mock("./pushNextSteps", () => ({ announcePush: mocks.announce }));
vi.mock("./notifications/toast", () => ({ toast: mocks.toast }));

import { offersPullFirst, pullAndPush, pushCommitted, pushErrorReason, toastPushError } from "./gitPushErrors";

const BEHIND = "origin/main has commits you don't have yet. Pull first, then push.";

beforeEach(() => vi.clearAllMocks());

describe("push errors", () => {
  it("offers Pull and push, not Retry, when origin is ahead", () => {
    const retry = vi.fn();
    const pullAndPush = vi.fn();
    expect(offersPullFirst(BEHIND)).toBe(true);
    toastPushError(BEHIND, `Couldn't push: ${BEHIND}`, { retry, pullAndPush });
    expect(mocks.toast.error).toHaveBeenCalledWith(`Couldn't push: ${BEHIND}`, {
      retry: undefined,
      action: { label: "Pull and push", onClick: pullAndPush },
    });
  });

  it("keeps Retry for any other failure", () => {
    const retry = vi.fn();
    const failure = "fatal: Authentication failed";
    expect(offersPullFirst(failure)).toBe(false);
    toastPushError(failure, `Couldn't push: ${failure}`, { retry, pullAndPush: vi.fn() });
    expect(mocks.toast.error).toHaveBeenCalledWith(`Couldn't push: ${failure}`, { retry, action: undefined });
  });

  it("pulls, then pushes", async () => {
    await pullAndPush("/p/web", "main");
    expect(mocks.pull).toHaveBeenCalledBefore(mocks.push);
    expect(mocks.announce).toHaveBeenCalledWith("Pulled and pushed main", "/p/web", { id: "t1" });
  });

  it("doesn't push when the pull fails", async () => {
    mocks.pull.mockRejectedValueOnce("Not possible to fast-forward, aborting.");
    await pullAndPush("/p/web", "main");
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.toast.error).toHaveBeenCalledWith(
      "Couldn't pull: Not possible to fast-forward, aborting.",
      expect.objectContaining({ id: "t1" }),
    );
  });
});

const OFFLINE = `ssh: Could not resolve hostname github.com: nodename nor servname provided, or not known
fatal: Could not read from remote repository.

Please make sure you have the correct access rights
and the repository exists.`;

describe("pushErrorReason", () => {
  it.each([
    [OFFLINE, "Could not resolve hostname github.com"],
    [
      "fatal: unable to access 'https://github.com/a/b.git/': Could not resolve host: github.com",
      "Could not resolve host: github.com",
    ],
    [
      "remote: error: GH006: Protected branch update failed for refs/heads/main.\nerror: failed to push some refs",
      "GH006: Protected branch update failed for refs/heads/main.",
    ],
    [
      "Warning: Permanently added 'github.com' to the list of known hosts.\ngit@github.com: Permission denied (publickey).",
      "git@github.com: Permission denied (publickey).",
    ],
    [BEHIND, BEHIND],
  ])("finds the reason in %j", (text, reason) => {
    expect(pushErrorReason(text)).toBe(reason);
  });
});

describe("pushCommitted", () => {
  const push = () => pushCommitted({ projectPath: "/p/web", committed: "Committed", flags: ["--tags"] });
  const shown = () => mocks.toast.error.mock.calls.at(-1)! as [string, { retry?: () => void; id?: string }];

  it("offers only the push again when the commit landed", async () => {
    mocks.push.mockRejectedValueOnce(OFFLINE);
    await push();
    expect(shown()).toEqual([
      "Committed, but not pushed",
      expect.objectContaining({ description: "Could not resolve hostname github.com", details: OFFLINE }),
    ]);

    shown()[1].retry!();
    await vi.waitFor(() =>
      expect(mocks.announce).toHaveBeenCalledWith("Committed and pushed", "/p/web", { id: "t1" }),
    );
    expect(mocks.push.mock.calls).toEqual([
      ["/p/web", ["--tags"]],
      ["/p/web", ["--tags"]],
    ]);
    expect(mocks.toast.loading).toHaveBeenCalledTimes(1);
  });

  it("keeps offering it on the same toast while the push goes on failing", async () => {
    mocks.push.mockRejectedValueOnce(OFFLINE).mockRejectedValueOnce(OFFLINE);
    await push();
    shown()[1].retry!();
    await vi.waitFor(() => expect(mocks.toast.error).toHaveBeenCalledTimes(2));
    expect(shown()).toEqual(["Committed, but not pushed", expect.objectContaining({ id: "t1" })]);
    expect(shown()[1].retry).toBeTypeOf("function");
  });

  it("says why on one line, without Details, when that is all git said", async () => {
    mocks.push.mockRejectedValueOnce(BEHIND);
    await push();
    expect(shown()[1]).toMatchObject({
      description: BEHIND,
      details: undefined,
      retry: undefined,
      action: { label: "Pull and push" },
    });
  });
});
