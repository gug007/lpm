import { describe, expect, it } from "vitest";
import type { JobHere } from "./jobLiveRuns";
import { offersRunAgain, runAgainBlocked } from "./jobRunAgain";
import { groupJobThreads, type JobHistoryEntry } from "./jobsFormat";

const offered = (...runs: Omit<JobHistoryEntry, "at">[]) => {
  const threads = groupJobThreads(runs.map((run, i) => ({ at: i + 1, ...run })));
  return threads.map((thread) => offersRunAgain(threads, thread));
};

describe("running a failed run again", () => {
  it("is offered on the newest run when it failed, ran too long, was stopped or failed its checks", () => {
    expect(offered({ result: "completed" }, { result: "error" })).toEqual([false, true]);
    expect(offered({ result: "timed-out" })).toEqual([true]);
    expect(offered({ result: "canceled" })).toEqual([true]);
    expect(offered({ result: "completed", verified: false })).toEqual([true]);
  });

  it("isn't offered on a good run, or once a newer one is in", () => {
    expect(offered({ result: "completed", verified: true })).toEqual([false]);
    expect(offered({ result: "error" }, { result: "completed" })).toEqual([false, false]);
  });

  it("stays on a failed run whose copy turned later ones away", () => {
    expect(offered({ result: "error", copy: "web-x1" }, { result: "skipped-pending-copy" })).toEqual([true, false]);
  });

  it("says why it can't start", () => {
    const job: JobHere = { id: "bump", valid: true, enabled: true, targets: ["web"] };
    expect(runAgainBlocked(job, "web")).toBeUndefined();
    expect(runAgainBlocked({ ...job, running: true }, "web")).toBe("It's already running");
    expect(runAgainBlocked({ ...job, enabled: false }, "web")).toBe("Turn it on to run it");
    const holds = [{ project: "web", copy: "web-x1", copyName: "Web copy" }];
    expect(runAgainBlocked({ ...job, holds }, "web")).toBe("Remove the last run's copy first");
  });
});
