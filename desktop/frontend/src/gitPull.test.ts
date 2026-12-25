// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  pull: vi.fn(async (..._args: unknown[]) => {}),
  pullError: vi.fn(),
  toast: { loading: vi.fn(() => "t1"), success: vi.fn(), error: vi.fn() },
}));

vi.mock("../bridge/commands", () => ({ PullBranch: mocks.pull }));
vi.mock("./gitPullErrors", () => ({ toastPullError: mocks.pullError }));
vi.mock("./notifications/toast", () => ({ toast: mocks.toast }));
vi.mock("./store/settings", () => ({ getSettings: () => ({}) }));

import { DEFAULT_PULL_CONFIG } from "./gitOptions";
import { pullBranch } from "./gitPull";
import { pulledText } from "./gitToastText";

beforeEach(() => vi.clearAllMocks());

describe("pullBranch", () => {
  it("turns its loading toast into what came in", async () => {
    await pullBranch("/p/web", "web", "main", 3);
    expect(mocks.pull).toHaveBeenCalledWith("/p/web", DEFAULT_PULL_CONFIG.strategy, expect.anything());
    expect(mocks.toast.success).toHaveBeenCalledWith(pulledText(3, "main"), { id: "t1", description: "web" });
    expect(mocks.pullError).not.toHaveBeenCalled();
  });

  it("offers the pull again when it fails, with the changes set aside or not", async () => {
    mocks.pull.mockRejectedValueOnce("local changes would be overwritten");
    await pullBranch("/p/web", "web", "main", 3);
    expect(mocks.toast.success).not.toHaveBeenCalled();
    const [, options] = mocks.pullError.mock.calls[0];
    options.retryWithAutostash();
    expect(mocks.pull).toHaveBeenCalledTimes(2);
    expect(mocks.pull.mock.calls[1][2]).not.toEqual(mocks.pull.mock.calls[0][2]);
  });
});
