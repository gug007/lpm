import { describe, expect, it } from "vitest";
import { jobRuns } from "./jobRunsUnread";
import type { JobInfo } from "./jobsFormat";

const job = (over: Partial<JobInfo>): JobInfo => ({ id: "j", valid: true, enabled: true, ...over });
const unread = (over: Partial<JobInfo>) => jobRuns(job(over)).map((run) => run.unread);

describe("jobRuns", () => {
  it("keeps the count each run came with", () => {
    const recentRuns = [
      { at: 1, result: "completed", unread: 0 },
      { at: 2, result: "completed", unread: 2 },
    ];
    expect(unread({ unread: 2, recentRuns })).toEqual([0, 2]);
  });

  it("marks the newest runs with something to read when an older lpm sent none", () => {
    const recentRuns = ["completed", "error", "nothing-to-do", "completed"].map((result, at) => ({ at, result }));
    expect(unread({ unread: 2, recentRuns })).toEqual([0, 1, 0, 1]);
    expect(unread({ unread: 0, recentRuns })).toEqual([0, 0, 0, 0]);
  });

  it("keeps how each run's check went, and takes the last run's when only it is known", () => {
    const recentRuns = [{ at: 1, result: "completed", verified: false, unread: 0 }];
    expect(jobRuns(job({ recentRuns }))[0].verified).toBe(false);
    expect(jobRuns(job({ lastRunAt: 5, lastResult: "completed", lastVerified: false }))[0].verified).toBe(false);
  });

  it("puts everything on the last run when that is the only one known", () => {
    expect(unread({ unread: 3, lastRunAt: 5, lastResult: "completed" })).toEqual([3]);
    expect(unread({})).toEqual([]);
  });
});
