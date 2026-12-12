import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  toast: Object.assign(vi.fn(), { error: vi.fn() }),
  check: vi.fn(),
}));

vi.mock("./notifications/toast", () => ({ toast: mocks.toast }));
vi.mock("../bridge/commands", () => ({ CheckForUpdate: mocks.check }));

import { checkForUpdates } from "./checkForUpdates";
import { useUpdateCheck } from "./store/updateCheck";

beforeEach(() => {
  mocks.toast.mockClear();
  mocks.toast.error.mockClear();
  useUpdateCheck.setState({ info: null, checkedAt: 0 });
});

describe("checkForUpdates", () => {
  it("says what it found and keeps it for the sidebar and Settings", async () => {
    mocks.check.mockResolvedValueOnce({ updateAvail: true, latestVersion: "0.9.0" });
    await checkForUpdates();
    expect(mocks.toast).toHaveBeenCalledWith("lpm 0.9.0 is available");
    expect(useUpdateCheck.getState().info?.latestVersion).toBe("0.9.0");
  });

  it("reads no answer, as Demo Mode gives, as up to date", async () => {
    mocks.check.mockResolvedValueOnce(null);
    await checkForUpdates();
    expect(mocks.toast).toHaveBeenCalledWith("lpm is up to date");
    expect(mocks.toast.error).not.toHaveBeenCalled();
  });
});
