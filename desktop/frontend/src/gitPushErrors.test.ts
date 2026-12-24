// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pull: vi.fn(async () => {}),
  push: vi.fn(async () => {}),
  announce: vi.fn(),
  toast: { loading: vi.fn(() => "t1"), success: vi.fn(), error: vi.fn() },
}));

vi.mock("../bridge/commands", () => ({ PullBranch: mocks.pull, GitPush: mocks.push }));
vi.mock("./pushNextSteps", () => ({ announcePush: mocks.announce }));
vi.mock("./notifications/toast", () => ({ toast: mocks.toast }));

import { offersPullFirst, pullAndPush, toastPushError } from "./gitPushErrors";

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
