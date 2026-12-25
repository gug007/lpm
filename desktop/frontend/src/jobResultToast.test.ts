import { beforeEach, describe, expect, it, vi } from "vitest";

const shown = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("./notifications/toast", () => ({ toast: Object.assign(vi.fn(), shown) }));
vi.mock("./hooks/useJobCommands", () => ({ runJobNow: vi.fn() }));
vi.mock("./toastProject", () => ({ toastProject: (name: string) => name }));

import { announceJobResult, type JobResult } from "./jobResultToast";

const finished: JobResult = {
  jobId: "nightly",
  name: "Nightly tests",
  result: "completed",
  project: "Shop",
  projectKey: "shop",
  detail: "built · checks failed",
};

describe("announceJobResult", () => {
  beforeEach(() => vi.clearAllMocks());

  it("calls a finished run finished", () => {
    announceJobResult(finished);
    expect(shown.success).toHaveBeenCalledWith(
      "Nightly tests",
      expect.objectContaining({ description: "Finished" }),
    );
  });

  it("says why a run couldn't start", () => {
    const detail = "Couldn't duplicate the project: No space left on device";
    announceJobResult({ ...finished, result: "error", detail });
    expect(shown.error).toHaveBeenCalledWith(
      "Nightly tests",
      expect.objectContaining({ description: "Hit a problem", quote: detail }),
    );
  });

  it("doesn't show a run whose checks failed as a success", () => {
    announceJobResult({ ...finished, checksFailed: true });
    expect(shown.success).not.toHaveBeenCalled();
    expect(shown.error).toHaveBeenCalledWith(
      "Nightly tests",
      expect.objectContaining({ description: "Finished, but its checks failed" }),
    );
  });
});
